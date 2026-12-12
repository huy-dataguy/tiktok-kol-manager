import { Injectable } from '@nestjs/common';
import { badRequest, notFound } from '../../common/errors';
import {
  AppRepository,
  BookingListQuery,
  CampaignInput,
  CreateBookingInput,
  UpdateBookingInput,
} from '../ports/app-repository';

@Injectable()
export class BookingService {
  constructor(private readonly repo: AppRepository) {}

  listCampaigns() {
    return this.repo.listCampaigns();
  }

  async getCampaign(id: string) {
    const campaign = await this.repo.getCampaign(id);
    if (!campaign) throw notFound('Không tìm thấy campaign', { id });
    return campaign;
  }

  async createCampaign(input: CampaignInput & { name: string }, actorId: string) {
    const campaign = await this.repo.createCampaign({ ...input, createdBy: actorId });
    await this.repo.insertAudit({
      actorId,
      action: 'campaign.created',
      entity: 'campaign',
      entityId: campaign.id,
      after: campaign,
    });
    return campaign;
  }

  async updateCampaign(id: string, patch: CampaignInput, actorId: string) {
    const before = await this.getCampaign(id);
    const campaign = await this.repo.updateCampaign(id, patch);
    await this.repo.insertAudit({
      actorId,
      action: 'campaign.updated',
      entity: 'campaign',
      entityId: id,
      before,
      after: campaign,
    });
    return campaign;
  }

  async deleteCampaign(id: string, actorId: string) {
    const before = await this.getCampaign(id);
    await this.repo.deleteCampaign(id);
    await this.repo.insertAudit({
      actorId,
      action: 'campaign.deleted',
      entity: 'campaign',
      entityId: id,
      before,
    });
  }

  listBookings(query: BookingListQuery) {
    return this.repo.listBookings(query);
  }

  async getBooking(id: string) {
    const booking = await this.repo.getBooking(id);
    if (!booking) throw notFound('Không tìm thấy booking', { id });
    return booking;
  }

  async createBooking(input: CreateBookingInput, actorId: string) {
    const kol = await this.repo.getKolById(input.kolId);
    if (!kol) throw notFound('Không tìm thấy KOL', { id: input.kolId });
    if (input.campaignId) {
      const campaign = await this.repo.getCampaign(input.campaignId);
      if (!campaign) throw notFound('Không tìm thấy campaign', { id: input.campaignId });
    }

    const booking = await this.repo.createBooking({ ...input, createdBy: actorId });
    await this.repo.insertAudit({
      actorId,
      action: 'booking.created',
      entity: 'booking',
      entityId: booking.id,
      after: booking,
    });
    return booking;
  }

  async updateBooking(id: string, patch: UpdateBookingInput, actorId: string) {
    const before = await this.getBooking(id);

    if (patch.status === 'completed') {
      const resultViews = patch.resultViews ?? before.result_views;
      const resultEngagement = patch.resultEngagement ?? before.result_engagement;
      if (resultViews === null || resultViews === undefined || resultEngagement === null || resultEngagement === undefined) {
        throw badRequest('Booking completed phải có resultViews và resultEngagement');
      }
    }

    const booking = await this.repo.updateBooking(id, patch);
    await this.repo.insertAudit({
      actorId,
      action: 'booking.updated',
      entity: 'booking',
      entityId: id,
      before,
      after: booking,
    });
    return booking;
  }

  pipeline() {
    return this.repo.getPipeline();
  }
}
