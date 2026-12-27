import 'dotenv/config';

const config = {
  port: 9001,
  env: 'test',
  secretKey: process.env.SECRET_KEY || 'test-only-secret',
  cors: {
    origin: 'http://localhost:5173',
    credentials: true,
  },
  rateLimit: {
    windowMs: 900000,
    max: 100,
  },
  jwt: {
    expired: 86400,
  },
};

export default config;
