import { Module } from '@nestjs/common';
import { BookingService } from '../../application/services/booking.service';
import { BookingsController, CampaignsController } from '../http/bookings.controller';

@Module({
  providers: [BookingService],
  controllers: [CampaignsController, BookingsController],
})
export class BookingModule {}
