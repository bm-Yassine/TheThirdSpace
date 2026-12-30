import {
  DEMO_UID,
  demoEventList,
  demoReputation,
  demoState,
} from './demoData';
import { demoModerate } from './demoModeration';
import { hasEventEnded } from './eventTime';
import type { ModerationAction, ModerationQueue } from './moderation';
import { countedStatus, counterChanges, decideApprovalOutcome, decideJoinOutcome } from './participation';
import { publicPlace } from './place';
import type { Attendee, AttendeeStatus, Rating, ReputationSummary } from './types';
import type { ChatMessage, ConversationSummary, UserCommitment, UserProfile } from '../Backend/firebase';

/**
 * Demo-mode implementation of the data layer.
 *
 * Mirrors the shape of `dataService` and reuses the same participation state
 * machine, so the flows behave identically to the Firestore-backed path —
 * joining a full event still waitlists, approving still moves the counters.
 * State is per-session and in memory.
 */

const delay = <T>(value: T, ms = 120): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

let blocked: string[] = [];

type Row = Parameters<typeof countedStatus>[0];

const applyCounters = (event: any, from: Row, to: Row) => {
  Object.entries(counterChanges(countedStatus(from), countedStatus(to))).forEach(([field, amount]) => {
    event[field] = Math.max((Number(event[field]) || 0) + amount, 0);
  });
};

const participantsFor = (eventId: string): Attendee[] => {
  if (!demoState.participants.has(eventId)) demoState.participants.set(eventId, []);
  return demoState.participants.get(eventId)!;
};

export const demoService = {
  async getUserProfile(uid: string): Promise<UserProfile | null> {
    if (uid === DEMO_UID) return delay(demoState.profile);
    const event = demoEventList().find((e: any) => e.createdBy === uid) as any;
    if (!event) return delay(null);
    return delay({
      uid,
      displayName: event.organizer?.name || 'Organizer',
      photoURL: null,
      bio: 'Puts things on in Paris, mostly so there’s someone to talk to.',
      interests: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  },

  async getCurrentUserProfile() {
    return delay(demoState.profile);
  },

  async ensureUserProfileFromAuthUser() {
    return delay(demoState.profile);
  },

  async updateUserProfile(_uid: string, updates: Partial<UserProfile>) {
    Object.assign(demoState.profile, updates, { updatedAt: new Date() });
    return delay(undefined);
  },

  async getUserByDisplayName(displayName: string) {
    if (displayName === demoState.profile.displayName) return delay(demoState.profile);
    return delay(null);
  },

  async getEvents(filters?: { organizerId?: string; limit?: number }) {
    let events = demoEventList() as any[];
    if (filters?.organizerId) {
      events = events.filter((event) => event.createdBy === filters.organizerId);
    }
    return delay(filters?.limit ? events.slice(0, filters.limit) : events);
  },

  async getTrends() {
    return null;
  },

  async getUpcomingEvents() {
    return delay(demoEventList());
  },

  async getEvent(eventId: string) {
    return delay(demoState.events.get(String(eventId)) || null);
  },

  async getCurrentUserCreatedEvents() {
    return delay(demoEventList().filter((event: any) => event.createdBy === DEMO_UID));
  },

  async getPlace(eventId: string) {
    const id = String(eventId);
    const mayKnow =
      demoState.events.get(id)?.createdBy === DEMO_UID || demoState.commitments.get(id)?.status === 'confirmed';
    return delay((mayKnow && demoState.places.get(id)) || null);
  },

  async createEvent({ place, ...eventData }: any) {
    const id = `demo-created-${Date.now()}`;
    demoState.places.set(id, place);
    demoState.events.set(id, {
      ...eventData,
      ...publicPlace(place),
      id,
      createdBy: DEMO_UID,
      attendees: 0,
      pendingCount: 0,
      waitlistCount: 0,
      status: 'active',
      createdAt: new Date(),
    });
    return delay(id);
  },

  async updateEvent(eventId: string, { place, ...changes }: any) {
    if (place) demoState.places.set(String(eventId), place);
    const updates = { ...changes, ...(place && publicPlace(place)) };
    const event = demoState.events.get(String(eventId));
    if (!event) throw new Error('Event not found');

    Object.assign(event, updates, { updatedAt: new Date() });

    // Keep endsAt derived, exactly as the Firestore path does.
    if (updates.startsAt || updates.durationMinutes) {
      const start = new Date(event.startsAt);
      const minutes = Number(event.durationMinutes) || 120;
      event.endsAt = new Date(start.getTime() + minutes * 60 * 1000).toISOString();
    }
    return delay(undefined);
  },

  async cancelEvent(eventId: string, reason?: string) {
    const event = demoState.events.get(String(eventId));
    if (!event) throw new Error('Event not found');

    event.status = 'cancelled';
    event.cancellationReason = reason?.trim() || '';
    event.cancelledAt = new Date();

    const notified = participantsFor(String(eventId)).filter((p) => p.status !== 'declined').length;
    return delay({ notified });
  },

  async reopenEvent(eventId: string) {
    const event = demoState.events.get(String(eventId));
    if (!event) throw new Error('Event not found');
    event.status = 'active';
    event.cancellationReason = '';
    event.cancelledAt = null;
    return delay(undefined);
  },

  async getUserFavorites() {
    return delay(Array.from(demoState.favorites));
  },

  async isFavorite(eventId: string) {
    return delay(demoState.favorites.has(String(eventId)));
  },

  async addToFavorites(eventId: string) {
    demoState.favorites.add(String(eventId));
    return delay(undefined);
  },

  async removeFromFavorites(eventId: string) {
    demoState.favorites.delete(String(eventId));
    return delay(undefined);
  },

  async joinEvent(eventId: string) {
    const id = String(eventId);
    const event = demoState.events.get(id);
    if (!event) throw new Error('This activity no longer exists.');
    const existing = demoState.commitments.get(id);
    if (existing) return delay({ status: existing.status, reason: existing.reason ?? 'direct' });

    const cost = Number(event.cost || 0);
    const outcome = decideJoinOutcome({
      confirmedCount: Number(event.attendees || 0),
      maxAttendees: Number(event.maxAttendees || 0),
      cost,
      requiresApproval: !!event.requiresApproval,
      paymentCompleted: false,
    });
    const row = {
      ...outcome,
      paymentStatus: cost > 0 ? ('pending' as const) : ('not_required' as const),
    };

    applyCounters(event, null, outcome);
    participantsFor(id).push({
      uid: DEMO_UID,
      name: demoState.profile.displayName,
      ...row,
      joinedAt: new Date(),
    });
    demoState.commitments.set(id, {
      eventId: id,
      ...row,
      committedAt: new Date(),
      eventTitle: event.title,
    });
    return delay(outcome);
  },

  async leaveEvent(eventId: string) {
    const id = String(eventId);
    const commitment = demoState.commitments.get(id);
    const event = demoState.events.get(id);
    if (event && commitment) applyCounters(event, commitment, null);
    demoState.commitments.delete(id);
    demoState.participants.set(id, participantsFor(id).filter((p) => p.uid !== DEMO_UID));
    return delay(undefined);
  },

  async getUserCommitments(): Promise<UserCommitment[]> {
    return delay(Array.from(demoState.commitments.values()));
  },

  async getAttendedEvents(uid: string) {
    const been =
      uid === DEMO_UID
        ? Array.from(demoState.commitments.values())
            .filter((commitment) => commitment.status === 'confirmed')
            .map((commitment) => String(commitment.eventId))
        : Array.from(demoState.participants.entries())
            .filter(([, list]) => list.some((p) => p.uid === uid && p.status === 'confirmed'))
            .map(([id]) => id);
    return delay(been.map((id) => demoState.events.get(id)).filter((event) => event && hasEventEnded(event)));
  },

  async getUserCommitment(eventId: string): Promise<UserCommitment | null> {
    return delay(demoState.commitments.get(String(eventId)) || null);
  },

  async getEventParticipants(eventId: string, status?: AttendeeStatus) {
    const list = participantsFor(String(eventId));
    return delay(status ? list.filter((p) => p.status === status) : [...list]);
  },

  subscribeToEventParticipants(
    eventId: string,
    onChange: (participants: Attendee[]) => void
  ) {
    onChange([...participantsFor(String(eventId))]);
    // Demo state only changes through this tab, so a poll keeps the live
    // screen in step after an approve or decline without a real listener.
    const timer = setInterval(() => onChange([...participantsFor(String(eventId))]), 700);
    return () => clearInterval(timer);
  },

  async decide(eventId: string, uid: string, answer: 'approve' | 'decline') {
    const event = demoState.events.get(String(eventId));
    const participant = participantsFor(String(eventId)).find((p) => p.uid === uid);
    if (!event || !participant) throw new Error('They’re no longer on the list.');

    const outcome =
      answer === 'decline'
        ? { status: 'declined' as const, reason: 'approval' as const }
        : decideApprovalOutcome({
            cost: Number(event.cost || 0),
            paymentCompleted: participant.paymentStatus === 'completed',
          });
    applyCounters(event, participant, outcome);
    Object.assign(participant, outcome);
    return delay(outcome);
  },

  async approveParticipant(eventId: string, uid: string) {
    return this.decide(eventId, uid, 'approve');
  },

  async declineParticipant(eventId: string, uid: string) {
    return this.decide(eventId, uid, 'decline');
  },

  /** Stands in for Stripe: pays for the place without any money. */
  async completeDemoPayment(eventId: string) {
    const event = demoState.events.get(String(eventId));
    const commitment = demoState.commitments.get(String(eventId));
    const row = participantsFor(String(eventId)).find((p) => p.uid === DEMO_UID);
    if (!event || !commitment) throw new Error('There isn’t a place waiting for your payment.');
    applyCounters(event, commitment, { status: 'confirmed' });
    for (const target of [commitment, row]) {
      if (target) Object.assign(target, { status: 'confirmed', reason: 'direct', paymentStatus: 'completed', paidAmount: Number(event.cost) });
    }
    return delay(undefined);
  },

  async getOrCreateConversation(otherUserId: string) {
    const existing = demoState.conversations.find((c) => c.otherUserId === otherUserId);
    if (existing) return delay(existing.id);

    const id = `demo-conv-${Date.now()}`;
    demoState.conversations.unshift({
      id,
      participantIds: [DEMO_UID, otherUserId],
      otherUserId,
      otherUserName:
        demoEventList().find((event: any) => event.createdBy === otherUserId)?.organizer.name || 'Someone',
      otherUserPhotoURL: null,
      lastMessage: '',
      updatedAt: new Date(),
    });
    demoState.messages.set(id, []);
    return delay(id);
  },

  async getUserConversations() {
    return delay([...demoState.conversations]);
  },

  async getConversationMessages(conversationId: string) {
    return delay([...(demoState.messages.get(conversationId) || [])]);
  },

  subscribeToConversations(onChange: (conversations: ConversationSummary[]) => void) {
    onChange([...demoState.conversations]);
    const timer = setInterval(() => onChange([...demoState.conversations]), 700);
    return () => clearInterval(timer);
  },

  async markConversationRead(conversationId: string) {
    const conversation = demoState.conversations.find((c) => c.id === conversationId);
    if (conversation) conversation.unread = false;
  },

  subscribeToConversationMessages(
    conversationId: string,
    onChange: (messages: ChatMessage[]) => void
  ) {
    onChange([...(demoState.messages.get(conversationId) || [])]);
    const timer = setInterval(
      () => onChange([...(demoState.messages.get(conversationId) || [])]),
      700
    );
    return () => clearInterval(timer);
  },

  async sendMessage(conversationId: string, text: string) {
    const list = demoState.messages.get(conversationId) || [];
    const message: ChatMessage = {
      id: `demo-msg-${Date.now()}`,
      conversationId,
      senderId: DEMO_UID,
      text,
      createdAt: new Date(),
    };
    demoState.messages.set(conversationId, [...list, message]);

    const conversation = demoState.conversations.find((c) => c.id === conversationId);
    if (conversation) {
      conversation.lastMessage = text;
      conversation.lastMessageSenderId = DEMO_UID;
      conversation.updatedAt = new Date();
    }
    return delay(message.id);
  },

  async reportContent() {
    return delay('demo-report');
  },

  async moderate(action: ModerationAction, id?: string): Promise<ModerationQueue> {
    return delay(demoModerate(action, id));
  },

  subscribeToNotifications(onChange: (items: any[]) => void) {
    // A couple of plausible entries so the inbox is explorable in demo mode.
    onChange([
      {
        id: 'demo-n1',
        kind: 'request_approved',
        title: 'You’re in',
        body: 'The host said yes. See you at Photography walk.',
        route: '/activity_detail',
        params: { eventId: '2' },
        readAt: null,
        createdAt: new Date(Date.now() - 1000 * 60 * 24),
      },
      {
        id: 'demo-n2',
        kind: 'new_message',
        title: 'Priya Raman',
        body: 'Perfect, see you at 7:30!',
        route: '/chats',
        params: { conversationId: 'demo-conv-1' },
        readAt: new Date(Date.now() - 1000 * 60 * 60 * 5),
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 6),
      },
    ]);
    return () => undefined;
  },

  async markNotificationsRead() {
    return delay(undefined);
  },

  async savePushToken() {
    return delay(undefined);
  },

  async blockUser(uid: string) {
    blocked.unshift(uid);
    return delay(undefined);
  },

  async unblockUser(uid: string) {
    blocked = blocked.filter((id) => id !== uid);
    return delay(undefined);
  },

  async getBlockedUserIds() {
    return delay([...blocked]);
  },

  async getBlockedPeople() {
    return Promise.all(
      blocked.map(async (uid) => ({ uid, name: (await this.getUserProfile(uid))?.displayName ?? 'Someone', photoURL: null }))
    );
  },

  async getHiddenHosts() {
    return delay([] as string[]);
  },

  async deleteAccountAndData() {
    return delay(undefined);
  },

  buildRatingId(eventId: string, raterUid: string, rateeUid: string) {
    return `${eventId}_${raterUid}_${rateeUid}`;
  },

  async submitRatings(eventId: string, entries: any[]) {
    entries.forEach((entry) => {
      demoState.ratings.push({
        id: this.buildRatingId(eventId, DEMO_UID, entry.rateeUid),
        eventId,
        raterUid: DEMO_UID,
        rateeUid: entry.rateeUid,
        rateeRole: entry.rateeRole,
        qualityId: entry.qualityId,
        qualityLabel: entry.qualityLabel,
        stars: entry.stars,
        createdAt: new Date(),
      } as Rating);
    });
    demoState.ratedEvents.add(String(eventId));
    return delay(undefined);
  },

  async getReputation(uid: string): Promise<ReputationSummary> {
    return delay(demoReputation(uid));
  },

  async getUserRatings(uid: string) {
    return delay(demoState.ratings.filter((rating) => rating.rateeUid === uid));
  },

  async hasRatedEvent(eventId: string) {
    return delay(demoState.ratedEvents.has(String(eventId)));
  },

  async getEventsAwaitingRating() {
    const attended = Array.from(demoState.commitments.values())
      .filter((c) => c.status === 'confirmed' && !demoState.ratedEvents.has(String(c.eventId)))
      .map((c) => demoState.events.get(String(c.eventId)))
      .filter(Boolean)
      .filter((event) => hasEventEnded(event))
      .map((event) => ({ event, role: 'attendee' as const }));

    const hosted = demoEventList()
      .filter((event: any) => event.createdBy === DEMO_UID)
      .filter((event) => hasEventEnded(event) && !demoState.ratedEvents.has(String(event.id)))
      .map((event) => ({ event, role: 'organizer' as const }));

    return delay([...hosted, ...attended]);
  },
};
