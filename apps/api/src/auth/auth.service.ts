import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher, SignInService } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation } from '../prisma/unique-violation.js';
import type { LoginCredentials, RegisterInput } from './auth.schemas.js';
import {
  isLocked,
  lockedUntilAfterFailure,
  minutesLeft,
} from './login-lockout.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly signInService: SignInService,
  ) {}

  // Agents register themselves and wait for the manager (D26). The answer is
  // the same for a new and an already registered phone, so nobody can use
  // this route to find out who has an account. The password is hashed first
  // so both cases take about the same time.
  async register(input: Omit<RegisterInput, 'turnstileToken'>): Promise<void> {
    const passwordHash = await this.hasher.hash(input.password);
    try {
      await this.prisma.user.create({
        data: {
          name: input.name,
          phone: input.phone,
          passwordHash,
          role: 'AGENT',
          status: 'PENDING',
        },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
    }
  }

  // Wrong passwords are counted per account and pause it after a few in a
  // row (D50, login-lockout.ts). An unknown phone has nothing to count; the
  // per-IP limit on the route still applies to it.
  async login(input: LoginCredentials) {
    const now = new Date();
    const user = await this.prisma.user.findUnique({
      where: { phone: input.phone },
      select: {
        id: true,
        name: true,
        role: true,
        status: true,
        passwordHash: true,
        failedLoginCount: true,
        lockedUntil: true,
      },
    });
    if (user && user.lockedUntil && isLocked(user.lockedUntil, now)) {
      throw new HttpException(
        `Too many wrong passwords. Try again in ${minutesLeft(user.lockedUntil, now)} min.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    // verify() checks a dummy hash for an unknown phone, so the response time
    // does not reveal which accounts exist.
    const valid = await this.hasher.verify(input.password, user?.passwordHash);
    if (!user || !valid) {
      if (user) {
        await this.recordFailure(user.id, now);
      }
      throw new UnauthorizedException('Invalid phone number or password');
    }
    if (user.failedLoginCount > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
    }
    // Only someone who knows the password learns the account status.
    if (user.status === 'PENDING') {
      throw new ForbiddenException(
        'Your account is waiting for the manager to approve it',
      );
    }
    if (user.status === 'DISABLED') {
      throw new ForbiddenException('Your account is disabled');
    }
    if (this.hasher.needsRehash(user.passwordHash)) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await this.hasher.hash(input.password) },
      });
    }
    await this.signInService.signIn(user.id, { method: 'password' });
    return { id: user.id, name: user.name, role: user.role };
  }

  // Counts one wrong password and pauses the account at the limit. The
  // increment is atomic, so simultaneous guesses are all counted.
  private async recordFailure(userId: string, now: Date): Promise<void> {
    const { failedLoginCount } = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });
    const lockedUntil = lockedUntilAfterFailure(failedLoginCount, now);
    if (lockedUntil) {
      await this.prisma.user.update({
        where: { id: userId },
        // A pause starts with a fresh count, so after it ends the account
        // gets the full number of tries again (D50, changed Dec 2026).
        data: { lockedUntil, failedLoginCount: 0 },
      });
    }
  }

  async logout(): Promise<void> {
    await this.signInService.signOut();
  }
}
