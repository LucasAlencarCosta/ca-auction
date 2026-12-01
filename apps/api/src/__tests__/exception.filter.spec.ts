import { ForbiddenException, HttpException, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AllExceptionsFilter } from '../shared/exception.filter';
import { AppError } from '../shared/app-error';

function run(error: unknown) {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  const host = { switchToHttp: () => ({ getResponse: () => res }) } as any;
  new AllExceptionsFilter().catch(error, host);
  return { status: res.status.mock.calls[0][0] as number, body: res.json.mock.calls[0][0] as { code: string; message: string } };
}

describe('AllExceptionsFilter', () => {
  beforeEach(() => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('passes AppError bodies through unchanged', () => {
    const { status, body } = run(new AppError('BID_LOT_ENDED'));
    expect(status).toBe(409);
    expect(body.code).toBe('BID_LOT_ENDED');
  });

  it.each([
    [new UnauthorizedException('nope'), 401, 'AUTH_REQUIRED'],
    [new ForbiddenException('nope'), 403, 'FORBIDDEN'],
    [new NotFoundException('nope'), 404, 'LOT_NOT_FOUND'],
    [new HttpException('too big', 413), 413, 'VALIDATION_FAILED'],
  ])('maps a plain %p to its stable error code', (error, expectedStatus, expectedCode) => {
    const { status, body } = run(error);
    expect(status).toBe(expectedStatus);
    expect(body.code).toBe(expectedCode);
  });

  it('hides unexpected errors behind INTERNAL_ERROR (500) without leaking the message', () => {
    const { status, body } = run(new Error('database password is hunter2'));
    expect(status).toBe(500);
    expect(body.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(body)).not.toContain('hunter2');
  });
});
