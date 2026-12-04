import { Router } from 'express';
import {
  FACTION_GROUPS,
  ROLE_CATALOG,
  ROLE_RULE_FIELDS,
  ROOM_PRESETS,
} from '../../../shared/index';

export const roleRouter = Router();

roleRouter.get('/catalog', (_req, res) => {
  res.json({
    ok: true,
    data: {
      factionGroups: FACTION_GROUPS,
      roles: ROLE_CATALOG,
      ruleFields: ROLE_RULE_FIELDS,
      presets: ROOM_PRESETS,
    },
  });
});
