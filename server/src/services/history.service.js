import AuditLog from '../models/AuditLog.js';
import { validateProjectId } from '../validators/project.validator.js';
import { validateHistoryQuery } from '../validators/history.validator.js';
import { verifyProjectOwnership } from './project.service.js';

const AUDIT_EVENT_PROJECTION =
  '_id projectId actorId key action environments before after createdAt';
const ACTOR_PUBLIC_PROJECTION = '_id name email';

function toPublicActor(actor) {
  if (!actor) {
    return null;
  }

  if (typeof actor === 'object' && actor._id !== undefined) {
    return {
      id: String(actor._id),
      ...(actor.name !== undefined ? { name: actor.name } : {}),
      ...(actor.email !== undefined ? { email: actor.email } : {}),
    };
  }

  return { id: String(actor) };
}

function toPublicSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return null;
  }

  const values = snapshot.values ?? {};

  return {
    key: snapshot.key,
    kind: snapshot.kind,
    type: snapshot.type,
    description: snapshot.description ?? '',
    values: {
      development: values.development,
      staging: values.staging,
      production: values.production,
    },
  };
}

export function toPublicAuditEvent(event) {
  return {
    id: String(event._id),
    projectId: String(event.projectId),
    actor: toPublicActor(event.actorId),
    key: event.key,
    action: event.action,
    environments: Array.isArray(event.environments) ? [...event.environments] : [],
    before: toPublicSnapshot(event.before),
    after: toPublicSnapshot(event.after),
    createdAt:
      event.createdAt instanceof Date ? event.createdAt.toISOString() : event.createdAt,
  };
}

export async function findAuditEventsByProject(projectId, { skip, limit }) {
  const query = AuditLog.find({ projectId })
    .select(AUDIT_EVENT_PROJECTION)
    .populate('actorId', ACTOR_PUBLIC_PROJECTION)
    .sort({ createdAt: -1, _id: -1 });

  if (skip !== undefined && skip > 0) {
    query.skip(skip);
  }

  const events = await query.limit(limit).lean();
  return events.map(toPublicAuditEvent);
}

export async function getProjectHistory(ownerId, rawProjectId, rawQuery = {}) {
  const projectId = validateProjectId(rawProjectId);
  const { page, limit } = validateHistoryQuery(rawQuery);
  await verifyProjectOwnership(ownerId, projectId);

  const skip = (page - 1) * limit;

  const [total, events] = await Promise.all([
    AuditLog.countDocuments({ projectId }),
    findAuditEventsByProject(projectId, { skip, limit }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    events,
    pagination: {
      total,
      page,
      limit,
      totalPages,
    },
  };
}
