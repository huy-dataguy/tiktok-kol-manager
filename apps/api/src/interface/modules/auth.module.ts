import { Module } from '@nestjs/common';
import { AuthService } from '../../application/services/auth.service';
import { AuthController } from '../http/auth.controller';

@Module({
  providers: [AuthService],
  controllers: [AuthController],
  exports: [AuthService],
})
export class AuthModule {}
