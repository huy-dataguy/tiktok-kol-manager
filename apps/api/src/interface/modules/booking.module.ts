import { Module } from '@nestjs/common';
import { BookingService } from '../../application/services/booking.service';
import { BookingsController } from '../http/bookings.controller';

@Module({
  providers: [BookingService],
  // `/campaigns` is now owned by CreatorPulseModule (CreatorPulse contract).
  controllers: [BookingsController],
})
export class BookingModule {}
