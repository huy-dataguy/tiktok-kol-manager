import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { env } from '../../config/env';
import { unauthorized } from '../../common/errors';
import { RequestUser } from '../../common/auth';
import { AppRepository } from '../ports/app-repository';

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: RequestUser & { displayName: string };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(
    private readonly repo: AppRepository,
    private readonly jwt: JwtService,
  ) {}

  private async issue(user: { id: string; email: string; role: RequestUser['role']; display_name: string }) {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role: user.role },
      { expiresIn: env.JWT_ACCESS_TTL_SECONDS },
    );

    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000);
    await this.repo.insertRefreshToken({
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        role: user.role,
      },
    };
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.repo.findUserByEmail(email);
    if (!user || !user.is_active) throw unauthorized('Email hoặc mật khẩu không đúng');

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) throw unauthorized('Email hoặc mật khẩu không đúng');

    return this.issue(user);
  }

  async refresh(token: string): Promise<AuthResult> {
    const row = await this.repo.findRefreshToken(hashToken(token));
    if (!row || row.revoked_at || row.expires_at.getTime() <= Date.now()) {
      throw unauthorized('Phiên đăng nhập đã hết hạn');
    }

    const user = await this.repo.findUserById(row.user_id);
    if (!user || !user.is_active) throw unauthorized('Tài khoản không còn hoạt động');

    await this.repo.revokeRefreshToken(row.id);
    return this.issue(user);
  }

  async logout(token: string): Promise<void> {
    const row = await this.repo.findRefreshToken(hashToken(token));
    if (row) await this.repo.revokeRefreshToken(row.id);
  }

  async me(userId: string): Promise<RequestUser & { displayName: string }> {
    const user = await this.repo.findUserById(userId);
    if (!user) throw unauthorized();
    return {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      role: user.role,
    };
  }
}
