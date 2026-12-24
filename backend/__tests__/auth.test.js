const request = require('supertest');
const { app } = require('./testServer');
const User = require('../models/user');

// Mock WebSocket
jest.mock('../websocket', () => {
  return jest.fn().mockImplementation(() => ({
    connect: jest.fn(),
    disconnect: jest.fn(),
    cleanup: jest.fn()
  }));
});

describe('Authentication Endpoints', () => {
  beforeEach(async () => {
    // Clear users before each test
    await User.deleteMany({});
  });

  describe('POST /api/users', () => {
    it('should create a new user with valid data', async () => {
      const userData = {
        fullName: 'Test User',
        email: 'test@example.com',
        password: 'testPassword123'
      };

      const response = await request(app)
        .post('/api/users')
        .send(userData);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('_id');
      expect(response.body.email).toBe(userData.email);
      expect(response.body.fullName).toBe(userData.fullName);
      expect(response.body).not.toHaveProperty('password');
    });

    it('should not create user with existing email', async () => {
      // First create a user
      await User.create({
        fullName: 'Existing User',
        email: 'test@example.com',
        password: 'password123'
      });

      // Try to create another user with same email
      const response = await request(app)
        .post('/api/users')
        .send({
          fullName: 'New User',
          email: 'test@example.com',
          password: 'password123'
        });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error', 'User with this email already exists');
    });
  });

  describe('POST /api/users/login', () => {
    beforeEach(async () => {
      // Create a test user
      await User.create({
        fullName: 'Test User',
        email: 'test@example.com',
        password: 'testPassword123'
      });
    });

    it('should login with valid credentials', async () => {
      const response = await request(app)
        .post('/api/users/login')
        .send({
          email: 'test@example.com',
          password: 'testPassword123'
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('token');
      expect(response.body.user).toHaveProperty('email', 'test@example.com');
      expect(response.body.user).not.toHaveProperty('password');
    });

    it('should not login with invalid password', async () => {
      const response = await request(app)
        .post('/api/users/login')
        .send({
          email: 'test@example.com',
          password: 'wrongPassword'
        });

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error', 'Invalid email or password');
    });

    it('should answer 401 for an account that was made with Google', async () => {
      await User.create({ fullName: 'Google User', email: 'google@example.com', authMethod: 'google', providerId: '1' });

      const response = await request(app)
        .post('/api/users/login')
        .send({ email: 'google@example.com', password: 'anything' });

      expect(response.status).toBe(401);
    });

    it('should not take a database operator for an email', async () => {
      const response = await request(app)
        .post('/api/users/login')
        .send({ email: { $gt: '' }, password: 'testPassword123' });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /auth/google/callback', () => {
    it('should return to the sign-in page when the visitor cancels', async () => {
      const response = await request(app)
        .get('/auth/google/callback?error=access_denied');

      expect(response.headers.location).toBe('https://stoxly.netlify.app/login');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should clear auth cookie on logout', async () => {
      const response = await request(app)
        .post('/api/auth/logout');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('message', 'Logged out successfully');
      expect(response.headers['set-cookie']).toBeDefined();
    });

    it('should clear the cookie the way it was set, or browsers keep it', async () => {
      const attributes = (response) => response.headers['set-cookie'][0].split('; ').filter((a) => /^(Path|HttpOnly|Secure|SameSite)/.test(a)).sort();
      await User.create({ fullName: 'Test User', email: 'test@example.com', password: 'testPassword123' });

      process.env.NODE_ENV = 'production';
      try {
        const login = await request(app).post('/api/users/login').send({ email: 'test@example.com', password: 'testPassword123' });
        const logout = await request(app).post('/api/auth/logout');

        expect(attributes(login)).toContain('SameSite=None');
        expect(attributes(logout)).toEqual(attributes(login));
      } finally {
        process.env.NODE_ENV = 'test';
      }
    });
  });
}); 