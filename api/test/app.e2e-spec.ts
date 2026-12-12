import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// Writes to DATABASE_URL: use a disposable test database only.
describe('Risky flows (e2e)', () => {
  let app: INestApplication;
  let token: string;
  let spaceId: number;
  const run = Date.now();
  const http = () => request(app.getHttpServer());
  const book = (start: number, end: number) =>
    http().post('/bookings').auth(token, { type: 'bearer' }).send({
      spaceId,
      startTime: `2030-01-01T${start}:00:00Z`,
      endTime: `2030-01-01T${end}:00:00Z`,
    });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    spaceId = (await app.get(PrismaService).space.create({ data: { name: `room-${run}` } })).id;
    const user = { email: `p${run}@test.dev`, password: 'secret123' };
    await http().post('/auth/register').send({ name: 'P', ...user, role: 'LIBRARIAN' }).expect(201);
    token = (await http().post('/auth/login').send(user)).body.access_token;
  });
  afterAll(() => app.close());

  it('blocks anonymous and patron genre writes', async () => {
    await http().post('/genres').send({ name: 'x' }).expect(401);
    await http().delete('/genres/1').auth(token, { type: 'bearer' }).expect(403);
  });

  it('keeps librarian data from patrons', async () => {
    await http().get('/borrow-requests').auth(token, { type: 'bearer' }).expect(403);
  });

  it('rejects overlaps but allows back-to-back bookings', async () => {
    await book(10, 12).expect(201);
    await book(11, 13).expect(409);
    await book(12, 13).expect(201);
    await book(15, 14).expect(400);
  });
});
