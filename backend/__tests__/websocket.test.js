const http = require('http');
const mongoose = require('mongoose');
const WebSocket = require('ws');
const Portfolio = require('../models/portfolio');
const setupWebSocketServer = require('../websocket');

// A stand-in for Alpaca's price stream, so that no test needs an open market.
const heard = [];
let stream, server, alpaca;
const say = (...messages) => alpaca.send(JSON.stringify(messages));
const quote = (S, bp) => ({ T: 'q', S, bp, ap: 1, bs: 1, as: 1, t: '2026-12-24T17:00:00Z' });

const until = async (check) => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 20));
  expect(check()).toBeTruthy();
};

// A visitor's page, which asks for its shares as soon as it is connected.
const visit = (symbols) => new Promise((resolve) => {
  const page = new WebSocket(`ws://127.0.0.1:${server.address().port}`);
  page.received = [];
  page.on('message', (message) => page.received.push(JSON.parse(message)));
  page.on('open', () => page.send(JSON.stringify({ action: 'subscribe', symbols }), () => resolve(page)));
});

beforeAll(async () => {
  stream = new WebSocket.Server({ port: 0 });
  stream.on('connection', (socket) => {
    alpaca = socket;
    socket.on('message', (message) => heard.push(JSON.parse(message)));
  });
  process.env.ALPACA_WSS_URL = `ws://127.0.0.1:${stream.address().port}`;
  server = http.createServer().listen(0);
  setupWebSocketServer(server);
  await until(() => heard.some(({ action }) => action === 'auth'));
});

afterAll(() => {
  server.close();
  stream.close();
});

describe('Live prices', () => {
  it('should remember shares asked for before the stream was ready', async () => {
    const page = await visit(['AAPL', 'BRK-B', null, 'TSLA']);
    await new Promise((resolve) => setTimeout(resolve, 200));
    say({ T: 'success', msg: 'authenticated' });

    await until(() => heard.some(({ action, quotes }) => action === 'subscribe' && quotes.includes('AAPL') && quotes.includes('TSLA')));
    expect(heard.at(-1).quotes).toEqual(['AAPL', 'TSLA']); // impossible tickers stay off the line that everyone shares
    page.close();
  });

  it('should release the shares that nobody watches any more', async () => {
    const first = await visit(['AAPL', 'TSLA']);
    const second = await visit(['AAPL']);
    await new Promise((resolve) => setTimeout(resolve, 200));
    heard.length = 0;

    first.close();
    await until(() => heard.length);
    second.close();
    await until(() => heard.length === 2);

    expect(heard).toEqual([{ action: 'unsubscribe', quotes: ['TSLA'] }, { action: 'unsubscribe', quotes: ['AAPL'] }]);
  });

  it('should save prices for every owner while quotes keep coming, and never a price of 0', async () => {
    const holding = (symbol) => ({ user: new mongoose.Types.ObjectId(), symbol, date: new Date('2024-03-20'), closingPrice: 175.5, currentPrice: 176.2, quantity: 1 });
    await Portfolio.create([holding('AAPL'), holding('AAPL'), holding('TSLA')]);
    const page = await visit(['AAPL', 'TSLA']);

    for (let i = 0; i < 14; i++) {
      say(quote('AAPL', 345), quote('TSLA', 0));
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    const prices = (await Portfolio.find().sort({ symbol: 1 })).map((h) => `${h.symbol} ${h.currentPrice}`);
    expect(prices).toEqual(['AAPL 345', 'AAPL 345', 'TSLA 176.2']);
    expect(page.received.length).toBeGreaterThan(0);
    expect(page.received.every(({ symbol, price }) => symbol === 'AAPL' && price === 345)).toBe(true);
    page.close();
  });
});
