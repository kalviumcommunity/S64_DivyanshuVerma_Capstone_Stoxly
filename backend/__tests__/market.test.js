const { inspect } = require('util');
const request = require('supertest');
const { app } = require('./testServer');

// Mock WebSocket
jest.mock('../websocket', () => {
  return jest.fn().mockImplementation(() => ({
    connect: jest.fn(),
    disconnect: jest.fn(),
    cleanup: jest.fn()
  }));
});

const newYork = (daysAgo = 0) => new Date(Date.now() - daysAgo * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const closingPrice = async (symbol, date) => (await request(app).get(`/api/stock/price?symbol=${symbol}&date=${date}`)).body.closingPrice;

describe('Market Data Endpoints', () => {
  describe('GET /api/stock/price', () => {
    it('should use the last close when the market was closed that day', async () => {
      const friday = await closingPrice('AAPL', '2024-03-22');

      expect(friday).toBeGreaterThan(0);
      expect(await closingPrice('AAPL', '2024-03-24')).toBe(friday);
    });

    it('should have a price for today', async () => {
      expect(await closingPrice('AAPL', newYork())).toBeGreaterThan(0);
    });

    it("should give prices from before a split in today's shares", async () => {
      // NVIDIA closed at $1,208.88 that day, then split ten for one.
      const price = await closingPrice('NVDA', '2024-06-07');

      expect(price).toBeGreaterThan(0);
      expect(price).toBeLessThan(200);
    });

    it('should survive an error page from Alpaca, and keep the keys out of the log', async () => {
      const log = jest.spyOn(console, 'error').mockImplementation(() => {});
      const key = process.env.ALPACA_API_KEY;
      process.env.ALPACA_API_KEY = 'wrong-key';
      try {
        const response = await request(app).get('/api/stock/price?symbol=AAPL&date=2024-03-22');

        expect(response.status).toBe(500);
        expect(log).toHaveBeenCalled();
        expect(inspect(log.mock.calls, { depth: 9 })).not.toContain('wrong-key');
      } finally {
        process.env.ALPACA_API_KEY = key;
      }
    });

    it('should answer 0 for a share that does not exist', async () => {
      expect(await closingPrice('ZZZZZ', '2024-03-22')).toBe(0);
      expect(await closingPrice('BRK-B', '2024-03-22')).toBe(0);
    });

    it('should get stock price for a date', async () => {
      const response = await request(app)
        .get('/api/stock/price?symbol=AAPL&date=2024-03-20');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('symbol', 'AAPL');
      expect(response.body).toHaveProperty('date', '2024-03-20');
      expect(response.body).toHaveProperty('closingPrice');
      expect(typeof response.body.closingPrice).toBe('number');
    });

    it('should return 400 for missing parameters', async () => {
      const response = await request(app)
        .get('/api/stock/price?symbol=AAPL');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /api/news', () => {
    it('should get news for specified symbols', async () => {
      const response = await request(app)
        .get('/api/news?symbols=AAPL,MSFT');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('AAPL');
      expect(response.body).toHaveProperty('MSFT');
      expect(Array.isArray(response.body.AAPL)).toBe(true);
    });

    it('should return 400 for missing symbols', async () => {
      const response = await request(app)
        .get('/api/news');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /api/asset-names', () => {
    it('should get company names for symbols', async () => {
      const response = await request(app)
        .get('/api/asset-names?symbols=AAPL,MSFT');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('AAPL');
      expect(response.body).toHaveProperty('MSFT');
      expect(typeof response.body.AAPL).toBe('string');
    });

    it('should send no other names', async () => {
      const response = await request(app)
        .get('/api/asset-names?symbols=AAPL,MSFT,ZZZZZ');

      expect(Object.keys(response.body).sort()).toEqual(['AAPL', 'MSFT']);
    });

    it('should return 400 for missing symbols', async () => {
      const response = await request(app)
        .get('/api/asset-names');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /api/market/latest-bars', () => {
    it('should get latest market bars', async () => {
      const response = await request(app)
        .get('/api/market/latest-bars?symbols=AAPL,MSFT');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('AAPL');
      expect(response.body.AAPL).toHaveProperty('c'); // closing price
      expect(response.body.AAPL).toHaveProperty('h'); // high price
      expect(response.body.AAPL).toHaveProperty('l'); // low price
      expect(response.body.AAPL).toHaveProperty('o'); // opening price
      expect(response.body.AAPL).toHaveProperty('v'); // volume
    });

    it('should return 400 for missing symbols', async () => {
      const response = await request(app)
        .get('/api/market/latest-bars');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });
  });

  // Holdings from before tickers were checked can still have one.
  it.each(['latest-bars', 'yesterday-close'])('should give %s of the other shares when one ticker is impossible', async (path) => {
    const response = await request(app).get(`/api/market/${path}?symbols=AAPL,BRK-B`);

    expect(response.status).toBe(200);
    expect(response.body.AAPL).toBeTruthy();
    expect(response.body['BRK-B']).toBeFalsy();
  });

  describe('GET /api/market/market-movers', () => {
    it('should get top gainers and losers', async () => {
      const response = await request(app)
        .get('/api/market/market-movers');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('gainers');
      expect(response.body).toHaveProperty('losers');
      expect(Array.isArray(response.body.gainers)).toBe(true);
      expect(Array.isArray(response.body.losers)).toBe(true);
      
      if (response.body.gainers.length > 0) {
        expect(response.body.gainers[0]).toHaveProperty('symbol');
        expect(response.body.gainers[0]).toHaveProperty('name');
        expect(response.body.gainers[0]).toHaveProperty('change');
      }
    });
  });

  describe('GET /api/market/yesterday-close', () => {
    it('should get yesterday closing prices', async () => {
      const response = await request(app)
        .get('/api/market/yesterday-close?symbols=AAPL,MSFT');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('AAPL');
      expect(response.body).toHaveProperty('MSFT');
      expect(typeof response.body.AAPL).toBe('number');
    });

    it("should never answer with the running day's own price", async () => {
      const today = await request(app).get('/api/market/yesterday-close?symbols=AAPL');
      const sunday = await request(app).get('/api/market/yesterday-close?symbols=AAPL&date=2024-03-24');

      expect(today.body.AAPL).toBe(await closingPrice('AAPL', newYork(1)));
      expect(sunday.body.AAPL).toBe(await closingPrice('AAPL', '2024-03-22'));
    });

    it('should return 400 for missing symbols', async () => {
      const response = await request(app)
        .get('/api/market/yesterday-close');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /api/market/calendar', () => {
    it('should get market calendar information', async () => {
      const response = await request(app)
        .get('/api/market/calendar');

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(0);
      expect(response.body[0]).toHaveProperty('date');
      expect(response.body[0]).toHaveProperty('open');
      expect(response.body[0]).toHaveProperty('close');
      expect(response.body[0]).toHaveProperty('session_open');
      expect(response.body[0]).toHaveProperty('session_close');
    });

    it('should send the days round today', async () => {
      const { body } = await request(app).get('/api/market/calendar');

      expect(body.length).toBeLessThan(70);
      expect(body.filter((day) => day.date < newYork()).length).toBeGreaterThan(5);
      expect(body.filter((day) => day.date > newYork()).length).toBeGreaterThan(40);
    });
  });

  describe('GET /api/user/profile-picture', () => {
    it.each([
      'https://example.com/',
      'http://169.254.169.254/latest/meta-data/',
      'http://lh3.googleusercontent.com/a/default-user',
      'https://lh3.googleusercontent.com.example.com/',
      'https://lh3.googleusercontent.com@example.com/',
    ])('should not fetch %s', async (url) => {
      const response = await request(app).get('/api/user/profile-picture').query({ url });

      expect(response.status).toBe(400);
    });

    it('should pass on a picture from Google', async () => {
      const response = await request(app).get('/api/user/profile-picture').query({ url: 'https://lh3.googleusercontent.com/a/default-user=s96-c' });

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toMatch(/^image\//);
    });
  });
}); 