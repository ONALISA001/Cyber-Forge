// Every investigation case, in the order the page lists them.

import { sshBreakinCase } from './ssh-breakin/case';
import { phishInvoiceCase } from './phish-invoice/case';
import { ransomwareCase } from './ransomware/case';
import { cloudKeyCase } from './cloud-key/case';
import { shopAdminCase } from './shop-admin/case';
import { insiderCase } from './insider/case';
import type { InvestigationCase } from './types';

let cached: InvestigationCase[] | null = null;

export function allCases(): InvestigationCase[] {
  return (cached ??= [sshBreakinCase(), phishInvoiceCase(), ransomwareCase(), cloudKeyCase(), shopAdminCase(), insiderCase()]);
}
