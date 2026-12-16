// Client-side REST integration for Google Calendar v3, Google Meet v2, and Google People (Contacts) API v1.
// All requests authenticate directly via short-lived in-memory OAuth access tokens (Bearer).

export interface GoogleCalendarSummary {
  id: string;
  summary: string;
  primary?: boolean;
  timeZone?: string;
  backgroundColor?: string;
  accessRole?: string;
}

export interface GoogleCalendarEventItem {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
  attendees?: Array<{ email: string; displayName?: string; responseStatus?: string }>;
  conferenceData?: {
    entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
  };
}

export interface GoogleMeetSpace {
  name: string;
  meetingUri: string;
  meetingCode: string;
  config?: {
    accessType?: 'ACCESS_TYPE_UNSPECIFIED' | 'OPEN' | 'TRUSTED' | 'RESTRICTED';
    entryPointAccess?: 'ENTRY_POINT_ACCESS_UNSPECIFIED' | 'ALL' | 'CREATOR_APP_ONLY';
  };
}

export interface GoogleMeetConferenceRecord {
  name: string;
  startTime?: string;
  endTime?: string;
  expireTime?: string;
  space?: string;
}

export interface GoogleContactPerson {
  resourceName: string;
  etag?: string;
  names?: Array<{ displayName?: string; givenName?: string; familyName?: string }>;
  emailAddresses?: Array<{ value?: string; type?: string }>;
  phoneNumbers?: Array<{ value?: string; type?: string }>;
  organizations?: Array<{ name?: string; title?: string }>;
  photos?: Array<{ url?: string }>;
  addresses?: Array<{ formattedValue?: string }>;
}

export class WorkspaceAuthExpiredError extends Error {
  constructor(message = 'Your Google Workspace session has expired. Please sign in with Google again.') {
    super(message);
    this.name = 'WorkspaceAuthExpiredError';
  }
}

async function workspaceFetch<T>(url: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new WorkspaceAuthExpiredError();
  }

  if (res.status === 204) {
    return {} as T;
  }

  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
  } & T;

  if (!res.ok) {
    throw new Error(data?.error?.message || `Google Workspace API failed (${res.status}).`);
  }

  return data;
}

// ---------- GOOGLE CALENDAR API v3 ----------

export async function listGoogleCalendars(accessToken: string): Promise<GoogleCalendarSummary[]> {
  const data = await workspaceFetch<{ items?: GoogleCalendarSummary[] }>(
    'https://www.googleapis.com/calendar/v3/users/me/calendarList',
    accessToken
  );
  return data.items ?? [];
}

export async function listGoogleCalendarEvents(
  accessToken: string,
  calendarId = 'primary',
  maxResults = 25
): Promise<GoogleCalendarEventItem[]> {
  const nowIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: nowIso,
    maxResults: String(maxResults),
  });
  const data = await workspaceFetch<{ items?: GoogleCalendarEventItem[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId
    )}/events?${params.toString()}`,
    accessToken
  );
  return data.items ?? [];
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  input: {
    summary: string;
    description?: string;
    location?: string;
    startIso: string;
    endIso: string;
    attendeeEmails?: string[];
    includeGoogleMeet?: boolean;
  }
): Promise<GoogleCalendarEventItem> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const body: Record<string, unknown> = {
    summary: input.summary,
    description: input.description || undefined,
    location: input.location || undefined,
    start: { dateTime: input.startIso, timeZone: tz },
    end: { dateTime: input.endIso, timeZone: tz },
  };
  if (input.attendeeEmails && input.attendeeEmails.length > 0) {
    body.attendees = input.attendeeEmails
      .map((e) => e.trim())
      .filter(Boolean)
      .map((email) => ({ email }));
  }
  if (input.includeGoogleMeet) {
    body.conferenceData = {
      createRequest: {
        requestId: `vybe-meet-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    };
  }
  const query = input.includeGoogleMeet ? '?conferenceDataVersion=1' : '';
  return workspaceFetch<GoogleCalendarEventItem>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId
    )}/events${query}`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function updateGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  patch: {
    summary?: string;
    description?: string;
    location?: string;
    startIso?: string;
    endIso?: string;
  }
): Promise<GoogleCalendarEventItem> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const body: Record<string, unknown> = {};
  if (patch.summary !== undefined) body.summary = patch.summary;
  if (patch.description !== undefined) body.description = patch.description;
  if (patch.location !== undefined) body.location = patch.location;
  if (patch.startIso) body.start = { dateTime: patch.startIso, timeZone: tz };
  if (patch.endIso) body.end = { dateTime: patch.endIso, timeZone: tz };

  return workspaceFetch<GoogleCalendarEventItem>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId
    )}/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string
): Promise<void> {
  await workspaceFetch<Record<string, never>>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId
    )}/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: 'DELETE',
    }
  );
}

// ---------- GOOGLE MEET API v2 ----------

export async function createGoogleMeetSpace(
  accessToken: string,
  accessType: 'OPEN' | 'TRUSTED' | 'RESTRICTED' = 'TRUSTED'
): Promise<GoogleMeetSpace> {
  return workspaceFetch<GoogleMeetSpace>('https://meet.googleapis.com/v2/spaces', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      config: { accessType },
    }),
  });
}

export async function updateGoogleMeetSpaceAccess(
  accessToken: string,
  spaceName: string,
  accessType: 'OPEN' | 'TRUSTED' | 'RESTRICTED'
): Promise<GoogleMeetSpace> {
  return workspaceFetch<GoogleMeetSpace>(
    `https://meet.googleapis.com/v2/${spaceName}?updateMask=config.accessType`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        name: spaceName,
        config: { accessType },
      }),
    }
  );
}

export async function listGoogleMeetConferenceRecords(
  accessToken: string
): Promise<GoogleMeetConferenceRecord[]> {
  const data = await workspaceFetch<{ conferenceRecords?: GoogleMeetConferenceRecord[] }>(
    'https://meet.googleapis.com/v2/conferenceRecords?pageSize=15',
    accessToken
  );
  return data.conferenceRecords ?? [];
}

// ---------- GOOGLE PEOPLE / CONTACTS API v1 ----------

export async function getMyGooglePersonProfile(
  accessToken: string
): Promise<GoogleContactPerson> {
  return workspaceFetch<GoogleContactPerson>(
    'https://people.googleapis.com/v1/people/me?personFields=names,emailAddresses,phoneNumbers,photos,organizations',
    accessToken
  );
}

export async function listGoogleContacts(
  accessToken: string,
  pageSize = 60
): Promise<GoogleContactPerson[]> {
  const data = await workspaceFetch<{ connections?: GoogleContactPerson[] }>(
    `https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,photos,organizations,addresses&pageSize=${pageSize}&sortOrder=FIRST_NAME_ASCENDING`,
    accessToken
  );
  return data.connections ?? [];
}

export async function searchGoogleContacts(
  accessToken: string,
  query: string
): Promise<GoogleContactPerson[]> {
  const params = new URLSearchParams({
    query,
    readMask: 'names,emailAddresses,phoneNumbers,photos,organizations,addresses',
    pageSize: '25',
  });
  const data = await workspaceFetch<{ results?: Array<{ person?: GoogleContactPerson }> }>(
    `https://people.googleapis.com/v1/people:searchContacts?${params.toString()}`,
    accessToken
  );
  return (data.results ?? []).map((r) => r.person).filter((p): p is GoogleContactPerson => Boolean(p));
}

export async function createGoogleContact(
  accessToken: string,
  input: {
    givenName: string;
    familyName?: string;
    email?: string;
    phone?: string;
    organization?: string;
  }
): Promise<GoogleContactPerson> {
  const payload: Record<string, unknown> = {
    names: [{ givenName: input.givenName, familyName: input.familyName || '' }],
  };
  if (input.email?.trim()) {
    payload.emailAddresses = [{ value: input.email.trim(), type: 'work' }];
  }
  if (input.phone?.trim()) {
    payload.phoneNumbers = [{ value: input.phone.trim(), type: 'mobile' }];
  }
  if (input.organization?.trim()) {
    payload.organizations = [{ name: input.organization.trim() }];
  }
  return workspaceFetch<GoogleContactPerson>(
    'https://people.googleapis.com/v1/people:createContact',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function updateGoogleContact(
  accessToken: string,
  resourceName: string,
  etag: string,
  input: {
    givenName: string;
    familyName?: string;
    email?: string;
    phone?: string;
  }
): Promise<GoogleContactPerson> {
  const body: Record<string, unknown> = {
    etag,
    names: [{ givenName: input.givenName, familyName: input.familyName || '' }],
    emailAddresses: input.email?.trim() ? [{ value: input.email.trim(), type: 'work' }] : [],
    phoneNumbers: input.phone?.trim() ? [{ value: input.phone.trim(), type: 'mobile' }] : [],
  };
  return workspaceFetch<GoogleContactPerson>(
    `https://people.googleapis.com/v1/${resourceName}:updateContact?updatePersonFields=names,emailAddresses,phoneNumbers`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteGoogleContact(
  accessToken: string,
  resourceName: string
): Promise<void> {
  await workspaceFetch<Record<string, never>>(
    `https://people.googleapis.com/v1/${resourceName}:deleteContact`,
    accessToken,
    {
      method: 'DELETE',
    }
  );
}

// ---------- PHONE CONTACT SYNC (VCARD + WEB CONTACT PICKER) ----------

export interface PhoneContactDraft {
  id: string;
  givenName: string;
  familyName?: string;
  displayName: string;
  email?: string;
  phone?: string;
  organization?: string;
  source: 'phone_picker' | 'vcard';
}

export function normalizePhoneDigits(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  return digits.length > 9 ? digits.slice(-9) : digits;
}

function decodeQuotedPrintable(input: string): string {
  try {
    const cleaned = input.replace(/=\r?\n/g, '');
    const bytes: number[] = [];
    for (let i = 0; i < cleaned.length; i++) {
      if (cleaned[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
        bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(cleaned.charCodeAt(i));
      }
    }
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  } catch {
    return input;
  }
}

function unescapeVCardValue(val: string): string {
  return val
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function splitDisplayName(fullName: string): { givenName: string; familyName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { givenName: 'Contact', familyName: '' };
  if (parts.length === 1) return { givenName: parts[0], familyName: '' };
  return {
    givenName: parts[0],
    familyName: parts.slice(1).join(' '),
  };
}

export function parseVCardContacts(vcfText: string): PhoneContactDraft[] {
  // Unfold RFC 6350/2426 continuation lines (CRLF or LF followed by space or tab)
  const unfolded = vcfText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const parsed: PhoneContactDraft[] = [];

  blocks.forEach((rawBlock, idx) => {
    const endIdx = rawBlock.search(/END:VCARD/i);
    const body = endIdx >= 0 ? rawBlock.slice(0, endIdx) : rawBlock;
    const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);

    let fullName = '';
    let nGiven = '';
    let nFamily = '';
    let email = '';
    let phone = '';
    let org = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const keyPart = line.slice(0, colonIdx).toUpperCase();
      let rawValue = line.slice(colonIdx + 1);
      if (keyPart.includes('ENCODING=QUOTED-PRINTABLE')) {
        rawValue = decodeQuotedPrintable(rawValue);
      }
      const keyName = keyPart.split(';')[0].replace(/^ITEM\d+\./, '');

      if (keyName === 'FN' && !fullName) {
        fullName = unescapeVCardValue(rawValue);
      } else if (keyName === 'N' && !nGiven && !nFamily) {
        const nParts = rawValue.split(';').map(unescapeVCardValue);
        nFamily = nParts[0] || '';
        nGiven = nParts[1] || '';
      } else if (keyName === 'TEL' && !phone) {
        phone = unescapeVCardValue(rawValue);
      } else if (keyName === 'EMAIL' && !email) {
        email = unescapeVCardValue(rawValue);
      } else if (keyName === 'ORG' && !org) {
        org = unescapeVCardValue(rawValue.split(';')[0] || '');
      }
    }

    let givenName = nGiven;
    let familyName = nFamily;
    let displayName = fullName || [nGiven, nFamily].filter(Boolean).join(' ').trim();

    if (!displayName) {
      displayName = email || phone || '';
    }
    if (!displayName) return;

    if (!givenName) {
      const split = splitDisplayName(displayName);
      givenName = split.givenName;
      if (!familyName) familyName = split.familyName;
    }

    parsed.push({
      id: `vcf_${idx}_${givenName}_${phone || email || idx}`,
      givenName: givenName.slice(0, 80),
      familyName: familyName.slice(0, 80),
      displayName: displayName.slice(0, 120),
      email: email.slice(0, 160) || undefined,
      phone: phone.slice(0, 40) || undefined,
      organization: org.slice(0, 120) || undefined,
      source: 'vcard',
    });
  });

  return parsed;
}

export function findMatchingGoogleContact(
  draft: PhoneContactDraft,
  existingContacts: GoogleContactPerson[]
): GoogleContactPerson | undefined {
  const draftPhone = normalizePhoneDigits(draft.phone);
  const draftEmail = (draft.email || '').trim().toLowerCase();
  const draftName = draft.displayName.trim().toLowerCase();

  return existingContacts.find((person) => {
    const pEmails = (person.emailAddresses ?? []).map((e) => (e.value || '').trim().toLowerCase());
    if (draftEmail && pEmails.includes(draftEmail)) return true;

    const pPhones = (person.phoneNumbers ?? []).map((p) => normalizePhoneDigits(p.value));
    if (draftPhone && draftPhone.length >= 7 && pPhones.includes(draftPhone)) return true;

    const pName = (person.names?.[0]?.displayName || '').trim().toLowerCase();
    if (!draftPhone && !draftEmail && draftName && pName === draftName) return true;

    return false;
  });
}

export function buildVCardFromGoogleContacts(contacts: GoogleContactPerson[]): string {
  const esc = (val: string) =>
    val.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');

  return contacts
    .map((person) => {
      const nameObj = person.names?.[0];
      const displayName =
        nameObj?.displayName ||
        person.emailAddresses?.[0]?.value ||
        person.phoneNumbers?.[0]?.value ||
        'Vybe Contact';
      const given = nameObj?.givenName || splitDisplayName(displayName).givenName;
      const family = nameObj?.familyName || splitDisplayName(displayName).familyName;
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${esc(displayName)}`,
        `N:${esc(family)};${esc(given)};;;`,
      ];
      for (const phone of person.phoneNumbers ?? []) {
        if (phone.value) lines.push(`TEL;TYPE=CELL:${phone.value.trim()}`);
      }
      for (const email of person.emailAddresses ?? []) {
        if (email.value) lines.push(`EMAIL;TYPE=INTERNET:${email.value.trim()}`);
      }
      const org = person.organizations?.[0]?.name;
      if (org) lines.push(`ORG:${esc(org)}`);
      lines.push('END:VCARD');
      return lines.join('\r\n');
    })
    .join('\r\n');
}

export async function syncPhoneContactsToGoogle(
  accessToken: string,
  drafts: PhoneContactDraft[],
  existingContacts: GoogleContactPerson[],
  onProgress?: (completed: number, total: number) => void
): Promise<{
  created: GoogleContactPerson[];
  skipped: number;
  failed: number;
}> {
  const created: GoogleContactPerson[] = [];
  let skipped = 0;
  let failed = 0;
  const known = [...existingContacts];

  for (let i = 0; i < drafts.length; i++) {
    const draft = drafts[i];
    if (findMatchingGoogleContact(draft, known)) {
      skipped++;
      onProgress?.(i + 1, drafts.length);
      continue;
    }
    try {
      const person = await createGoogleContact(accessToken, {
        givenName: draft.givenName,
        familyName: draft.familyName,
        email: draft.email,
        phone: draft.phone,
        organization: draft.organization,
      });
      created.push(person);
      known.push(person);
    } catch (err) {
      if (err instanceof WorkspaceAuthExpiredError) {
        throw err;
      }
      failed++;
    }
    onProgress?.(i + 1, drafts.length);
  }

  return { created, skipped, failed };
}

