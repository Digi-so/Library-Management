import { BorrowRequestsService } from './borrow-requests.service.js';

const prisma = () => ({
  book: { findMany: vi.fn().mockResolvedValue([{ id: 1 }]) },
  borrowRequest: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  $transaction: vi.fn(),
});

describe('BorrowRequestsService', () => {
  let db: ReturnType<typeof prisma>;
  let service: BorrowRequestsService;
  beforeEach(() => {
    db = prisma();
    service = new BorrowRequestsService(db as never);
  });
  afterEach(() => vi.useRealTimers());

  it('creates one request per unique book', async () => {
    await service.create(7, [1, 1]);
    expect(db.borrowRequest.create).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown books', async () => {
    await expect(service.create(7, [1, 2])).rejects.toThrow('could not be found');
  });

  it('charges 5 per late day on return', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-04T00:00:00Z') });
    db.borrowRequest.findUnique.mockResolvedValue({ status: 'BORROWED', dueDate: new Date('2026-12-01T00:00:00Z') });
    await service.updateStatus(1, { status: 'RETURNED' });
    expect(db.borrowRequest.update.mock.calls[0][0].data.fineAmount).toBe(15);
  });

  it('does not recalculate a returned loan', async () => {
    db.borrowRequest.findUnique.mockResolvedValue({ status: 'RETURNED' });
    await expect(service.updateStatus(1, { status: 'RETURNED' })).rejects.toThrow('already been returned');
    expect(db.borrowRequest.update).not.toHaveBeenCalled();
  });
});
