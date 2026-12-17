// Every investigation case, in the order the page lists them.

import { sshBreakinCase } from './ssh-breakin/case';
import { phishInvoiceCase } from './phish-invoice/case';
import type { InvestigationCase } from './types';

let cached: InvestigationCase[] | null = null;

export function allCases(): InvestigationCase[] {
  return (cached ??= [sshBreakinCase(), phishInvoiceCase()]);
}
