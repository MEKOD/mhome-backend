import 'dotenv/config';

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  JWT_SECRET: process.env.JWT_SECRET ?? 'change-me',
  NODE_ENV: process.env.NODE_ENV ?? 'development',
};
