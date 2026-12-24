import { PrismaClient } from '@prisma/client';

export * from '@prisma/client';
export const db = new PrismaClient();
export * from './links';
export * from './plans';
