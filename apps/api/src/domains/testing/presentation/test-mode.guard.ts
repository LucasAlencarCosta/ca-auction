import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';
import { cfg } from '../../../config';

/** Outside TEST_MODE=1 the /api/test/* endpoints do not exist (404). Evaluated on every request. */
@Injectable()
export class TestModeGuard implements CanActivate {
  canActivate(): boolean {
    if (!cfg().testMode) throw new NotFoundException('Not Found');
    return true;
  }
}
