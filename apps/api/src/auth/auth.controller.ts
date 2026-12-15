import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { TurnstileService } from '../turnstile/turnstile.service.js';
import type { AuthUser } from './auth-types.js';
import {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';

// TODO(confirm): the limits are starting points. Guessing is slowed by the IP
// limit, the hasher's cost and the per-account lockout (D50, login-lockout.ts).
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly turnstile: TurnstileService,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(
    @Body({ schema: registerSchema }) body: RegisterInput,
    @Ip() ip: string,
  ) {
    const { turnstileToken, ...input } = body;
    await this.turnstile.verify(turnstileToken, ip);
    await this.auth.register(input);
    return {
      message:
        'Registration received. The manager must approve your account before you can sign in.',
    };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Ip() ip: string,
  ) {
    // Bot check first (M1 in the Dec 13 security review), so a script cannot
    // count wrong passwords against someone's phone without solving it.
    const { turnstileToken, ...credentials } = body;
    await this.turnstile.verify(turnstileToken, ip);
    return this.auth.login(credentials);
  }

  @Post('logout')
  @HttpCode(204)
  async logout() {
    await this.auth.logout();
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return { id: user.id, name: user.name, role: user.role };
  }
}
