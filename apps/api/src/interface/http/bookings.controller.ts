import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { Roles } from '../../common/auth';
import { CurrentUser } from '../../common/current-user.decorator';
import { paged } from '../../common/pagination';
import { ZodValidationPipe } from '../../common/zod.pipe';
import { BookingService } from '../../application/services/booking.service';

const campaignSchema = z.object({
  name: z.string().min(1),
  product: z.string().nullable().optional(),
  objective: z.string().nullable().optional(),
  budget: z.coerce.number().nullable().optional(),
  currency: z.string().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  status: z.enum(['draft', 'active', 'completed', 'cancelled']).optional(),
});

const campaignUpdateSchema = campaignSchema.partial();

const bookingSchema = z.object({
  campaignId: z.string().uuid().nullable().optional(),
  kolId: z.string().uuid(),
  status: z
    .enum(['prospect', 'contacted', 'negotiating', 'booked', 'completed', 'cancelled'])
    .optional(),
  contactChannel: z.string().nullable().optional(),
  quotedPrice: z.coerce.number().nullable().optional(),
  currency: z.string().optional(),
  deliverables: z.string().nullable().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
});

const bookingUpdateSchema = bookingSchema.partial().extend({
  resultViews: z.coerce.number().int().nullable().optional(),
  resultEngagement: z.coerce.number().int().nullable().optional(),
  resultNotes: z.string().nullable().optional(),
});

const listBookingSchema = z.object({
  campaignId: z.string().uuid().optional(),
  kolId: z.string().uuid().optional(),
  status: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

type CampaignBody = z.infer<typeof campaignSchema>;
type CampaignUpdateBody = z.infer<typeof campaignUpdateSchema>;
type BookingBody = z.infer<typeof bookingSchema>;
type BookingUpdateBody = z.infer<typeof bookingUpdateSchema>;
type ListBookingQuery = z.infer<typeof listBookingSchema>;

@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly booking: BookingService) {}

  @Get()
  list() {
    return this.booking.listCampaigns();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.booking.getCampaign(id);
  }

  @Roles('admin', 'analyst')
  @Post()
  create(
    @Body(new ZodValidationPipe(campaignSchema)) body: CampaignBody,
    @CurrentUser() user: { id: string },
  ) {
    return this.booking.createCampaign(body, user.id);
  }

  @Roles('admin', 'analyst')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(campaignUpdateSchema)) body: CampaignUpdateBody,
    @CurrentUser() user: { id: string },
  ) {
    return this.booking.updateCampaign(id, body, user.id);
  }

  @Roles('admin', 'analyst')
  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    await this.booking.deleteCampaign(id, user.id);
    return { ok: true };
  }
}

@Controller('bookings')
export class BookingsController {
  constructor(private readonly booking: BookingService) {}

  @Get()
  async list(@Query(new ZodValidationPipe(listBookingSchema)) query: ListBookingQuery) {
    const result = await this.booking.listBookings(query);
    return paged(result.items, result.total, {
      page: query.page,
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
    });
  }

  @Get('pipeline')
  pipeline() {
    return this.booking.pipeline();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.booking.getBooking(id);
  }

  @Roles('admin', 'analyst')
  @Post()
  create(
    @Body(new ZodValidationPipe(bookingSchema)) body: BookingBody,
    @CurrentUser() user: { id: string },
  ) {
    return this.booking.createBooking(body, user.id);
  }

  @Roles('admin', 'analyst')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(bookingUpdateSchema)) body: BookingUpdateBody,
    @CurrentUser() user: { id: string },
  ) {
    return this.booking.updateBooking(id, body, user.id);
  }
}
