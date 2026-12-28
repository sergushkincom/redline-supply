import type { Campaign, Iso, ProposedChange, SeedData, SupplierDocument } from './types';

export type HistoryKind = 'request' | 'reply' | 'decision' | 'certificate' | 'note';

export interface HistoryEvent {
  id: string;
  kind: HistoryKind;
  at: Iso;
  campaignId?: string;
  campaignName?: string;
  campaignStatus?: Campaign['status'];
  dueAt?: Iso;
  recipientState?: Campaign['recipients'][number]['state'];
  contactId?: string;
  articleIds?: string[];
  changeId?: string;
  field?: string;
  from?: unknown;
  to?: unknown;
  decision?: 'approve' | 'reject';
  userId?: string;
  note?: string;
  changeState?: ProposedChange['state'];
  documentId?: string;
  documentName?: string;
  documentKind?: string;
  expiresAt?: Iso;
  fileId?: string;
  title?: string;
  body?: string;
  link?: string;
}

export function supplierIdForChange(data: SeedData, change: ProposedChange): string {
  if (change.entity === 'supplier') return change.entityId;
  const campaign = data.campaigns.find((item) => item.id === change.campaignId);
  const recipient = campaign?.recipients.find((item) => item.articleIds.includes(change.entityId));
  if (recipient) return recipient.supplierId;
  return data.articles.find((article) => article.id === change.entityId)?.supplierIds[0] ?? '';
}

function certificateEvent(document: SupplierDocument): HistoryEvent | null {
  if (!document.expiresAt) return null;
  return {
    id: `cert_${document.id}`,
    kind: 'certificate',
    at: document.expiresAt,
    documentId: document.id,
    documentName: document.name,
    documentKind: document.kind,
    expiresAt: document.expiresAt,
    fileId: document.fileId,
  };
}

export function supplierHistory(data: SeedData, supplierId: string): HistoryEvent[] {
  const events: HistoryEvent[] = [];

  for (const campaign of data.campaigns) {
    if (!campaign.sentAt) continue;
    const mine = campaign.recipients.filter((recipient) => recipient.supplierId === supplierId);
    if (mine.length === 0) continue;

    const first = mine[0];
    events.push({
      id: `req_${campaign.id}_${supplierId}`,
      kind: 'request',
      at: campaign.sentAt,
      campaignId: campaign.id,
      campaignName: campaign.name,
      campaignStatus: campaign.status,
      dueAt: campaign.dueAt,
      recipientState: first?.state,
      contactId: first?.contactId,
      articleIds: mine.flatMap((recipient) => recipient.articleIds),
    });

    for (const recipient of mine) {
      if (!recipient.lastResponseAt) continue;
      events.push({
        id: `reply_${campaign.id}_${recipient.contactId}`,
        kind: 'reply',
        at: recipient.lastResponseAt,
        campaignId: campaign.id,
        campaignName: campaign.name,
        campaignStatus: campaign.status,
        dueAt: campaign.dueAt,
        recipientState: recipient.state,
        contactId: recipient.contactId,
        articleIds: recipient.articleIds,
      });
    }
  }

  for (const change of data.changes) {
    if (supplierIdForChange(data, change) !== supplierId) continue;
    const campaign = data.campaigns.find((item) => item.id === change.campaignId);
    for (const [index, decision] of change.decisions.entries()) {
      events.push({
        id: `dec_${change.id}_${decision.userId}_${index}`,
        kind: 'decision',
        at: decision.at,
        campaignId: change.campaignId,
        campaignName: campaign?.name,
        changeId: change.id,
        field: change.field,
        from: change.from,
        to: change.to,
        decision: decision.decision,
        userId: decision.userId,
        note: decision.note,
        changeState: change.state,
      });
    }
  }

  for (const document of data.documents) {
    if (document.supplierId !== supplierId) continue;
    const event = certificateEvent(document);
    if (event) events.push(event);
  }

  for (const activity of data.activities) {
    if (activity.supplierId !== supplierId) continue;
    if (activity.kind === 'change_applied' || activity.kind === 'change_rejected' || activity.kind === 'request_reply') continue;
    events.push({
      id: activity.id,
      kind: 'note',
      at: activity.at,
      title: activity.title,
      body: activity.body,
      link: activity.link,
    });
  }

  return events.sort((left, right) => right.at.localeCompare(left.at) || left.id.localeCompare(right.id));
}
