/**
 * Who runs this copy of Cortex. The terms, privacy, refunds, delivery and contact pages are built
 * from this, and none of them exists until everything required is filled in.
 *
 * All of it becomes public. Running your own copy? Put your own details here, not ours.
 */
export const BUSINESS = {
  /** The name on your registration, or your own name if you trade as yourself. */
  legalName: '',
  /** Where people write to you. Use an address made for this, as it will get spam. */
  email: '',
  /** Full postal address, on one line. */
  address: '',
  /** Optional, but Indian e-commerce rules ask for a number. */
  phone: '',
  /** The person who answers complaints, by name. */
  complaintsContact: '',
  /** Its courts settle disputes, for example "Pune, Maharashtra". */
  courtsOf: '',
  /** The company your live database is hosted with, for example "Supabase". */
  databaseHost: '',
  /** Days in which someone gets their first payment back, no questions asked. 0 for none. */
  refundDays: 7,
  /** When these pages last changed, for example "31 December 2026". */
  updated: '',
};

const { legalName, email, address, complaintsContact, courtsOf, databaseHost, updated } = BUSINESS;
export const policiesReady = [legalName, email, address, complaintsContact, courtsOf, databaseHost, updated].every(
  (text) => text.trim() !== '',
);

export const POLICIES = [
  ['/terms', 'Terms'],
  ['/privacy', 'Privacy'],
  ['/refunds', 'Refunds'],
  ['/delivery', 'Delivery'],
  ['/contact', 'Contact'],
] as const;
