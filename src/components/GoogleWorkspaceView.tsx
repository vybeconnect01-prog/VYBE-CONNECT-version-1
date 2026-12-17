import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
  initWorkspaceAuth,
} from '../lib/firebase';
import {
  buildVCardFromGoogleContacts,
  createGoogleCalendarEvent,
  createGoogleContact,
  createGoogleMeetSpace,
  deleteGoogleCalendarEvent,
  deleteGoogleContact,
  findMatchingGoogleContact,
  GoogleCalendarEventItem,
  GoogleCalendarSummary,
  GoogleContactPerson,
  GoogleMeetConferenceRecord,
  GoogleMeetSpace,
  listGoogleCalendarEvents,
  listGoogleCalendars,
  listGoogleContacts,
  listGoogleMeetConferenceRecords,
  parseVCardContacts,
  PhoneContactDraft,
  searchGoogleContacts,
  splitDisplayName,
  syncPhoneContactsToGoogle,
  updateGoogleCalendarEvent,
  updateGoogleContact,
  updateGoogleMeetSpaceAccess,
  WorkspaceAuthExpiredError,
} from '../lib/googleWorkspace';
import { GoogleSignInButton } from './GoogleSignInButton';
import { formatFirebaseAuthError } from '../lib/authErrors';

type WorkspaceTab = 'calendar' | 'meet' | 'contacts';

interface GoogleWorkspaceViewProps {
  initialTab?: WorkspaceTab;
  userHandle: string;
  onShowToast?: (msg: string, icon?: string) => void;
  onOpenLocationOnMap?: (locationQuery: string) => void;
}

interface PendingConfirmAction {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

function toLocalInputValue(iso?: string): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 60 * 60 * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function GoogleWorkspaceView({
  initialTab = 'calendar',
  userHandle,
  onShowToast,
  onOpenLocationOnMap,
}: GoogleWorkspaceViewProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialTab);
  const [accessToken, setAccessToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getWorkspaceAccessToken());
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<PendingConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Calendar state
  const [calendars, setCalendars] = useState<GoogleCalendarSummary[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState<string>('primary');
  const [events, setEvents] = useState<GoogleCalendarEventItem[]>([]);
  const [loadingCalendar, setLoadingCalendar] = useState(false);
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [eventSummary, setEventSummary] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventStart, setEventStart] = useState(() => toLocalInputValue());
  const [eventEnd, setEventEnd] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString())
  );
  const [eventAttendees, setEventAttendees] = useState('');
  const [eventWithMeet, setEventWithMeet] = useState(true);
  const [editingEvent, setEditingEvent] = useState<GoogleCalendarEventItem | null>(null);
  const [editSummary, setEditSummary] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');

  // Meet state
  const [createdSpaces, setCreatedSpaces] = useState<GoogleMeetSpace[]>([]);
  const [conferenceRecords, setConferenceRecords] = useState<GoogleMeetConferenceRecord[]>([]);
  const [loadingMeet, setLoadingMeet] = useState(false);
  const [meetAccessType, setMeetAccessType] = useState<'OPEN' | 'TRUSTED' | 'RESTRICTED'>('TRUSTED');

  // Contacts state
  const [contacts, setContacts] = useState<GoogleContactPerson[]>([]);
  const [contactSearch, setContactSearch] = useState('');
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [showCreateContact, setShowCreateContact] = useState(false);
  const [newGivenName, setNewGivenName] = useState('');
  const [newFamilyName, setNewFamilyName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newOrg, setNewOrg] = useState('');
  const [editingContact, setEditingContact] = useState<GoogleContactPerson | null>(null);
  const [editGivenName, setEditGivenName] = useState('');
  const [editFamilyName, setEditFamilyName] = useState('');
  const [editContactEmail, setEditContactEmail] = useState('');
  const [editContactPhone, setEditContactPhone] = useState('');

  // Phone contact sync & direct display state
  const vcfInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedPhoneContacts, setLoadedPhoneContacts] = useState<PhoneContactDraft[]>([]);
  const [phoneSyncCandidates, setPhoneSyncCandidates] = useState<PhoneContactDraft[]>([]);
  const [phoneSyncSelectedIds, setPhoneSyncSelectedIds] = useState<Record<string, boolean>>({});
  const [phoneSyncPreviewOpen, setPhoneSyncPreviewOpen] = useState(false);
  const [phoneSyncBusy, setPhoneSyncBusy] = useState(false);
  const [phoneSyncProgress, setPhoneSyncProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [phoneSyncStatusMsg, setPhoneSyncStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const unsub = initWorkspaceAuth(
      (_user, token) => {
        setAccessToken(token);
        setNeedsAuth(false);
      },
      () => {
        setAccessToken(getWorkspaceAccessToken());
        setNeedsAuth(!getWorkspaceAccessToken());
      }
    );
    return unsub;
  }, []);

  const handleExpiredOrError = useCallback((err: unknown) => {
    if (err instanceof WorkspaceAuthExpiredError) {
      clearWorkspaceAccessToken();
      setAccessToken(null);
      setNeedsAuth(true);
    }
    setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Google Workspace.');
  }, []);

  const loadCalendarData = useCallback(
    async (token: string, calId: string) => {
      setLoadingCalendar(true);
      setErrorMsg(null);
      try {
        const [calList, evList] = await Promise.all([
          listGoogleCalendars(token),
          listGoogleCalendarEvents(token, calId),
        ]);
        setCalendars(calList);
        setEvents(evList);
      } catch (err) {
        handleExpiredOrError(err);
      } finally {
        setLoadingCalendar(false);
      }
    },
    [handleExpiredOrError]
  );

  const loadMeetData = useCallback(
    async (token: string) => {
      setLoadingMeet(true);
      setErrorMsg(null);
      try {
        const records = await listGoogleMeetConferenceRecords(token);
        setConferenceRecords(records);
      } catch (err) {
        handleExpiredOrError(err);
      } finally {
        setLoadingMeet(false);
      }
    },
    [handleExpiredOrError]
  );

  const loadContactsData = useCallback(
    async (token: string, query = '') => {
      setLoadingContacts(true);
      setErrorMsg(null);
      try {
        const list = query.trim()
          ? await searchGoogleContacts(token, query.trim())
          : await listGoogleContacts(token);
        setContacts(list);
      } catch (err) {
        handleExpiredOrError(err);
      } finally {
        setLoadingContacts(false);
      }
    },
    [handleExpiredOrError]
  );

  useEffect(() => {
    if (!accessToken) return;
    if (activeTab === 'calendar') {
      void loadCalendarData(accessToken, selectedCalendarId);
    } else if (activeTab === 'meet') {
      void loadMeetData(accessToken);
    } else {
      void loadContactsData(accessToken);
    }
  }, [
    accessToken,
    activeTab,
    selectedCalendarId,
    loadCalendarData,
    loadMeetData,
    loadContactsData,
  ]);

  const handleGoogleConnect = async () => {
    setConnecting(true);
    setErrorMsg(null);
    try {
      const { accessToken: token } = await connectGoogleWorkspace();
      setAccessToken(token);
      setNeedsAuth(false);
      onShowToast?.('Connected to Google Workspace', '✓');
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err, { mode: 'google' }).message);
    } finally {
      setConnecting(false);
    }
  };

  const runWithConfirm = async () => {
    if (!confirmModal) return;
    setConfirmBusy(true);
    try {
      await confirmModal.onConfirm();
      setConfirmModal(null);
    } catch (err) {
      handleExpiredOrError(err);
      setConfirmModal(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  // Calendar actions
  const handleCreateEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !eventSummary.trim() || !eventStart || !eventEnd) return;
    setLoadingCalendar(true);
    setErrorMsg(null);
    try {
      const attendees = eventAttendees
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      const created = await createGoogleCalendarEvent(accessToken, selectedCalendarId, {
        summary: eventSummary.trim(),
        description: eventDescription.trim(),
        location: eventLocation.trim(),
        startIso: new Date(eventStart).toISOString(),
        endIso: new Date(eventEnd).toISOString(),
        attendeeEmails: attendees,
        includeGoogleMeet: eventWithMeet,
      });
      setEvents((prev) => [created, ...prev]);
      setEventSummary('');
      setEventDescription('');
      setEventLocation('');
      setEventAttendees('');
      setShowCreateEvent(false);
      onShowToast?.('Event scheduled in Google Calendar', '📅');
    } catch (err) {
      handleExpiredOrError(err);
    } finally {
      setLoadingCalendar(false);
    }
  };

  const requestUpdateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !editingEvent) return;
    const target = editingEvent;
    setConfirmModal({
      title: `Update "${target.summary || 'Untitled Event'}"?`,
      description:
        'This will modify the title, location, and schedule directly in your Google Calendar.',
      confirmLabel: 'Confirm Update',
      onConfirm: async () => {
        const updated = await updateGoogleCalendarEvent(
          accessToken,
          selectedCalendarId,
          target.id,
          {
            summary: editSummary.trim() || target.summary,
            location: editLocation.trim(),
            startIso: editStart ? new Date(editStart).toISOString() : undefined,
            endIso: editEnd ? new Date(editEnd).toISOString() : undefined,
          }
        );
        setEvents((prev) => prev.map((ev) => (ev.id === target.id ? updated : ev)));
        setEditingEvent(null);
        onShowToast?.('Google Calendar event updated', '✓');
      },
    });
  };

  const requestDeleteEvent = (ev: GoogleCalendarEventItem) => {
    if (!accessToken) return;
    setConfirmModal({
      title: `Delete "${ev.summary || 'Untitled Event'}"?`,
      description:
        'This permanently deletes the event from your Google Calendar and cannot be undone.',
      confirmLabel: 'Delete Event',
      destructive: true,
      onConfirm: async () => {
        await deleteGoogleCalendarEvent(accessToken, selectedCalendarId, ev.id);
        setEvents((prev) => prev.filter((item) => item.id !== ev.id));
        onShowToast?.('Event deleted from Google Calendar', '🗑️');
      },
    });
  };

  // Meet actions
  const handleCreateMeetRoom = async () => {
    if (!accessToken) return;
    setLoadingMeet(true);
    setErrorMsg(null);
    try {
      const space = await createGoogleMeetSpace(accessToken, meetAccessType);
      setCreatedSpaces((prev) => [space, ...prev]);
      onShowToast?.('Google Meet studio link created', '🎥');
    } catch (err) {
      handleExpiredOrError(err);
    } finally {
      setLoadingMeet(false);
    }
  };

  const requestChangeMeetAccess = (
    space: GoogleMeetSpace,
    nextAccess: 'OPEN' | 'TRUSTED' | 'RESTRICTED'
  ) => {
    if (!accessToken) return;
    setConfirmModal({
      title: `Change Meet room "${space.meetingCode}" access to ${nextAccess}?`,
      description:
        nextAccess === 'OPEN'
          ? 'Anyone with the Meet link will be able to join without knocking.'
          : nextAccess === 'RESTRICTED'
          ? 'Only explicitly invited guests will be able to join without knocking.'
          : 'Members of your Google Workspace org can join directly; guests must knock.',
      confirmLabel: 'Update Meet Settings',
      onConfirm: async () => {
        const updated = await updateGoogleMeetSpaceAccess(accessToken, space.name, nextAccess);
        setCreatedSpaces((prev) =>
          prev.map((item) => (item.name === space.name ? updated : item))
        );
        onShowToast?.('Google Meet access updated', '✓');
      },
    });
  };

  // Contacts actions
  const handleCreateContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !newGivenName.trim()) return;
    setLoadingContacts(true);
    setErrorMsg(null);
    try {
      const created = await createGoogleContact(accessToken, {
        givenName: newGivenName.trim(),
        familyName: newFamilyName.trim(),
        email: newEmail.trim(),
        phone: newPhone.trim(),
        organization: newOrg.trim(),
      });
      setContacts((prev) => [created, ...prev]);
      setNewGivenName('');
      setNewFamilyName('');
      setNewEmail('');
      setNewPhone('');
      setNewOrg('');
      setShowCreateContact(false);
      onShowToast?.('Contact saved to Google Contacts', '👤');
    } catch (err) {
      handleExpiredOrError(err);
    } finally {
      setLoadingContacts(false);
    }
  };

  const requestUpdateContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !editingContact) return;
    const person = editingContact;
    const displayName =
      person.names?.[0]?.displayName || `${editGivenName} ${editFamilyName}`.trim() || 'Contact';
    setConfirmModal({
      title: `Update contact "${displayName}"?`,
      description:
        'This will overwrite the name, email, and phone number in your Google Contacts.',
      confirmLabel: 'Save Contact Changes',
      onConfirm: async () => {
        const updated = await updateGoogleContact(
          accessToken,
          person.resourceName,
          person.etag || '',
          {
            givenName: editGivenName.trim(),
            familyName: editFamilyName.trim(),
            email: editContactEmail.trim(),
            phone: editContactPhone.trim(),
          }
        );
        setContacts((prev) =>
          prev.map((c) => (c.resourceName === person.resourceName ? updated : c))
        );
        setEditingContact(null);
        onShowToast?.('Google Contact updated', '✓');
      },
    });
  };

  const requestDeleteContact = (person: GoogleContactPerson) => {
    if (!accessToken) return;
    const label = person.names?.[0]?.displayName || person.emailAddresses?.[0]?.value || 'contact';
    setConfirmModal({
      title: `Delete "${label}" from Google Contacts?`,
      description: 'This permanently deletes this person from your Google Contacts address book.',
      confirmLabel: 'Delete Contact',
      destructive: true,
      onConfirm: async () => {
        await deleteGoogleContact(accessToken, person.resourceName);
        setContacts((prev) => prev.filter((c) => c.resourceName !== person.resourceName));
        onShowToast?.('Contact deleted', '🗑️');
      },
    });
  };

  // Phone Contacts Display & Sync actions
  const openPhoneSyncPreview = (drafts: PhoneContactDraft[]) => {
    if (drafts.length === 0) {
      setErrorMsg('No contacts were found in that phone selection or vCard file.');
      return;
    }
    const selectionMap: Record<string, boolean> = {};
    for (const d of drafts) {
      const alreadySynced = Boolean(findMatchingGoogleContact(d, contacts));
      selectionMap[d.id] = !alreadySynced;
    }
    setPhoneSyncCandidates(drafts);
    setPhoneSyncSelectedIds(selectionMap);
    setPhoneSyncProgress(null);
    setPhoneSyncPreviewOpen(true);
    setErrorMsg(null);
  };

  const mergeLoadedPhoneContacts = (drafts: PhoneContactDraft[]) => {
    setLoadedPhoneContacts((prev) => {
      const seen = new Set(
        prev.map((c) => `${c.displayName.toLowerCase()}|${c.phone || ''}|${c.email || ''}`)
      );
      const next = [...prev];
      for (const d of drafts) {
        const key = `${d.displayName.toLowerCase()}|${d.phone || ''}|${d.email || ''}`;
        if (!seen.has(key)) {
          seen.add(key);
          next.push(d);
        }
      }
      return next;
    });
  };

  const handlePickFromPhoneContacts = async () => {
    setErrorMsg(null);
    setPhoneSyncStatusMsg(null);
    const nav = navigator as unknown as {
      contacts?: {
        select?: (
          properties: string[],
          options?: { multiple?: boolean }
        ) => Promise<
          Array<{
            name?: string[];
            email?: string[];
            tel?: string[];
          }>
        >;
      };
    };

    if (!nav.contacts || typeof nav.contacts.select !== 'function') {
      setPhoneSyncStatusMsg(
        'Direct phone Contact Picker requires Chrome or Samsung Browser in a top-level mobile tab. Tap "Import Phone .vcf" to display contacts exported from your phone right here.'
      );
      vcfInputRef.current?.click();
      return;
    }

    try {
      const selected = await nav.contacts.select(['name', 'email', 'tel'], { multiple: true });
      if (!selected || selected.length === 0) return;

      const drafts: PhoneContactDraft[] = selected
        .map<PhoneContactDraft | null>((item, idx) => {
          const displayName =
            item.name?.[0]?.trim() || item.tel?.[0]?.trim() || item.email?.[0]?.trim() || '';
          if (!displayName) return null;
          const { givenName, familyName } = splitDisplayName(displayName);
          return {
            id: `phone_${idx}_${givenName}_${item.tel?.[0] || idx}`,
            givenName,
            familyName,
            displayName,
            email: item.email?.[0]?.trim() || undefined,
            phone: item.tel?.[0]?.trim() || undefined,
            source: 'phone_picker',
          };
        })
        .filter((d): d is PhoneContactDraft => d !== null);

      if (drafts.length > 0) {
        mergeLoadedPhoneContacts(drafts);
        setPhoneSyncStatusMsg(
          `Loaded ${drafts.length} contact(s) from your phone. Tap "Sync to Google" anytime to save them to Google Contacts.`
        );
        onShowToast?.(`Displaying ${drafts.length} phone contact(s)`, '📱');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.toLowerCase().includes('top-level') ||
        msg.toLowerCase().includes('frame') ||
        msg.toLowerCase().includes('security') ||
        msg.toLowerCase().includes('permission')
      ) {
        setPhoneSyncStatusMsg(
          'Your browser blocked direct Contact Picker permission inside this embedded preview frame. Open in a full browser tab for 1-tap permission, or tap "Import Phone .vcf" to display phone contacts right here.'
        );
      } else if (msg) {
        setPhoneSyncStatusMsg(`Phone picker unavailable (${msg}). Use "Import Phone .vcf" instead.`);
      }
    }
  };

  const handleVCardFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setPhoneSyncStatusMsg(null);
    try {
      const text = await file.text();
      const drafts = parseVCardContacts(text);
      if (drafts.length === 0) {
        setErrorMsg('No contacts were found in that .vcf file.');
        return;
      }
      mergeLoadedPhoneContacts(drafts);
      setPhoneSyncStatusMsg(
        `Displaying ${drafts.length} contact(s) loaded from your phone file.`
      );
      onShowToast?.(`Loaded ${drafts.length} phone contact(s)`, '📱');
    } catch {
      setErrorMsg('Unable to read that .vcf file. Please export a valid vCard from your phone.');
    }
  };

  const handleConfirmPhoneSync = async () => {
    if (!accessToken) return;
    const chosen = phoneSyncCandidates.filter((c) => phoneSyncSelectedIds[c.id]);
    if (chosen.length === 0) return;

    setPhoneSyncBusy(true);
    setPhoneSyncProgress({ done: 0, total: chosen.length });
    setErrorMsg(null);
    try {
      const res = await syncPhoneContactsToGoogle(accessToken, chosen, contacts, (done, total) => {
        setPhoneSyncProgress({ done, total });
      });
      if (res.created.length > 0) {
        setContacts((prev) => [...res.created, ...prev]);
      }
      setPhoneSyncPreviewOpen(false);
      setPhoneSyncCandidates([]);
      const summary = [
        res.created.length > 0 ? `${res.created.length} synced` : null,
        res.skipped > 0 ? `${res.skipped} already in Google` : null,
        res.failed > 0 ? `${res.failed} failed` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      setPhoneSyncStatusMsg(`Phone sync complete: ${summary || 'Up to date'}.`);
      onShowToast?.(
        res.created.length > 0
          ? `Synced ${res.created.length} phone contact(s) to Google`
          : 'Phone contacts already up to date',
        '📱'
      );
    } catch (err) {
      handleExpiredOrError(err);
      setPhoneSyncPreviewOpen(false);
    } finally {
      setPhoneSyncBusy(false);
      setPhoneSyncProgress(null);
    }
  };

  const handleExportContactsVCard = () => {
    if (contacts.length === 0) {
      onShowToast?.('No contacts loaded to export yet', 'ℹ️');
      return;
    }
    const vcf = buildVCardFromGoogleContacts(contacts);
    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vybe-google-contacts.vcf';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onShowToast?.(`Exported ${contacts.length} contacts as .vcf for your phone`, '📥');
  };

  const tabs: { id: WorkspaceTab; label: string; icon: React.ReactNode }[] = [
    { id: 'calendar', label: 'Google Calendar', icon: <CalendarIcon className="w-4 h-4" /> },
    { id: 'meet', label: 'Google Meet', icon: <Video className="w-4 h-4" /> },
    { id: 'contacts', label: 'Contacts', icon: <Users className="w-4 h-4" /> },
  ];

  return (
    <section className="w-full h-full overflow-y-auto no-scrollbar bg-obsidian pt-5 pb-24 lg:pb-10 px-4 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-extrabold text-xl text-white">
              Creator Schedule &amp; Workspace
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Sync live streams with Google Calendar, launch Google Meet studios, and invite Contacts.
            </p>
          </div>
          {accessToken && (
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'calendar') void loadCalendarData(accessToken, selectedCalendarId);
                else if (activeTab === 'meet') void loadMeetData(accessToken);
                else void loadContactsData(accessToken, contactSearch);
              }}
              className="self-start sm:self-auto px-3.5 py-2 min-h-[38px] rounded-xl glass border border-white/10 text-xs font-semibold text-zinc-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync Now</span>
            </button>
          )}
        </header>

        {/* Sub-Navigation */}
        <div
          role="tablist"
          aria-label="Google Workspace tools"
          className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-card border border-white/10"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 px-3 min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-vybePurple text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-500/12 border border-red-500/35 text-xs text-red-200 flex items-center justify-between gap-3">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="text-red-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Auth Gate (Contacts also allows direct phone permission loading right away) */}
        {needsAuth || !accessToken ? (
          <div className="space-y-4">
            {activeTab === 'contacts' && (
              <div className="bg-surface border border-vybeCyan/30 rounded-3xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center text-vybeCyan shrink-0">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-display font-bold text-sm text-white">
                        Display Contacts from Phone (With Permission)
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Grant phone contacts permission to view your contacts directly here, or sign in with Google below to sync across devices.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <input
                      ref={vcfInputRef}
                      type="file"
                      accept=".vcf,text/vcard,text/x-vcard"
                      onChange={(e) => void handleVCardFileUpload(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => void handlePickFromPhoneContacts()}
                      className="px-4 py-2.5 min-h-[40px] rounded-xl bg-vybePurple text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>Allow Phone Contacts</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => vcfInputRef.current?.click()}
                      className="px-3.5 py-2.5 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-vybeCyan" />
                      <span>Load .vcf File</span>
                    </button>
                  </div>
                </div>
                {phoneSyncStatusMsg && (
                  <div className="p-2.5 rounded-xl bg-vybeCyan/10 border border-vybeCyan/25 text-[11px] text-zinc-200">
                    {phoneSyncStatusMsg}
                  </div>
                )}
                {loadedPhoneContacts.length > 0 && (
                  <div className="grid sm:grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
                    {loadedPhoneContacts.map((person) => (
                      <article
                        key={person.id}
                        className="bg-card border border-white/10 rounded-2xl p-3.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="font-display font-bold text-sm text-white truncate">
                            {person.displayName}
                          </div>
                          {person.phone && (
                            <div className="text-xs text-vybeCyan font-mono tabular-nums">
                              {person.phone}
                            </div>
                          )}
                          {person.email && (
                            <div className="text-[11px] text-zinc-400 truncate">{person.email}</div>
                          )}
                        </div>
                        {person.phone && (
                          <a
                            href={`tel:${person.phone.replace(/[^\d+]/g, '')}`}
                            className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white shrink-0"
                          >
                            Call
                          </a>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="bg-surface border border-white/12 rounded-3xl p-6 sm:p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center text-vybeCyan">
                {activeTab === 'calendar' ? (
                  <CalendarIcon className="w-7 h-7" />
                ) : activeTab === 'meet' ? (
                  <Video className="w-7 h-7" />
                ) : (
                  <Users className="w-7 h-7" />
                )}
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="font-display font-extrabold text-base text-white">
                  Connect your Google Account
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Grant temporary session permission to read and manage your Google Calendar events,
                  create Google Meet rooms, and sync your Google Contacts directly in VYBE CONNECT.
                </p>
              </div>
              <div className="pt-1 flex justify-center">
                <GoogleSignInButton loading={connecting} onClick={() => void handleGoogleConnect()} />
              </div>
            </div>
          </div>
        ) : activeTab === 'calendar' ? (
          /* CALENDAR PANEL */
          <div className="space-y-4">
            <div className="bg-card border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <CalendarIcon className="w-4 h-4 text-vybeCyan shrink-0" />
                <select
                  aria-label="Select Google Calendar"
                  value={selectedCalendarId}
                  onChange={(e) => setSelectedCalendarId(e.target.value)}
                  className="bg-obsidian border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-vybeCyan max-w-full"
                >
                  <option value="primary">Primary Calendar</option>
                  {calendars
                    .filter((c) => !c.primary)
                    .map((cal) => (
                      <option key={cal.id} value={cal.id}>
                        {cal.summary}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEventSummary(`${userHandle} LIVE Creator Stream`);
                    setEventDescription(
                      'Scheduled live broadcast & interactive fan Q&A on VYBE CONNECT.'
                    );
                    setEventWithMeet(true);
                    setShowCreateEvent(true);
                  }}
                  className="px-3.5 py-2 min-h-[38px] rounded-xl bg-vybeCyan/15 border border-vybeCyan/40 text-xs font-bold text-vybeCyan hover:bg-vybeCyan/25 cursor-pointer"
                >
                  Quick Schedule Live
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateEvent((s) => !s)}
                  className="px-4 py-2 min-h-[38px] rounded-xl vybe-gradient-bg text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>New Event</span>
                </button>
              </div>
            </div>

            {showCreateEvent && (
              <form
                onSubmit={(e) => void handleCreateEventSubmit(e)}
                className="bg-surface border border-white/15 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-white">
                    Create Google Calendar Event
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowCreateEvent(false)}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={eventSummary}
                    onChange={(e) => setEventSummary(e.target.value)}
                    placeholder="Event title (e.g. Live Afro-Synth Set)"
                    className="bg-card border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-vybeCyan"
                  />
                  <input
                    type="text"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    placeholder="Location / Venue (optional)"
                    className="bg-card border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-vybeCyan"
                  />
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Start</label>
                    <input
                      type="datetime-local"
                      required
                      value={eventStart}
                      onChange={(e) => setEventStart(e.target.value)}
                      className="w-full bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">End</label>
                    <input
                      type="datetime-local"
                      required
                      value={eventEnd}
                      onChange={(e) => setEventEnd(e.target.value)}
                      className="w-full bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono tabular-nums"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={eventAttendees}
                  onChange={(e) => setEventAttendees(e.target.value)}
                  placeholder="Guest emails (comma separated, optional)"
                  className="w-full bg-card border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-vybeCyan"
                />
                <textarea
                  rows={2}
                  value={eventDescription}
                  onChange={(e) => setEventDescription(e.target.value)}
                  placeholder="Agenda or stream notes..."
                  className="w-full bg-card border border-white/10 rounded-xl p-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-vybeCyan resize-none"
                />
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eventWithMeet}
                    onChange={(e) => setEventWithMeet(e.target.checked)}
                    className="accent-vybeCyan"
                  />
                  <span>Automatically attach a Google Meet video conferencing link</span>
                </label>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCreateEvent(false)}
                    className="px-4 py-2 rounded-xl bg-white/5 text-xs font-semibold text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loadingCalendar}
                    className="px-5 py-2 rounded-xl bg-vybePurple text-white text-xs font-extrabold cursor-pointer"
                  >
                    {loadingCalendar ? 'Saving...' : 'Schedule Event'}
                  </button>
                </div>
              </form>
            )}

            {/* Events List */}
            {loadingCalendar && events.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-400">
                Loading Google Calendar events...
              </div>
            ) : events.length === 0 ? (
              <div className="bg-card border border-white/10 rounded-2xl p-8 text-center space-y-2">
                <CalendarIcon className="w-8 h-8 text-zinc-500 mx-auto" />
                <p className="text-sm font-bold text-white">No upcoming events found</p>
                <p className="text-xs text-zinc-400">
                  Create a creator session or meetup above to sync it to Google Calendar.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {events.map((ev) => {
                  const meetUri =
                    ev.hangoutLink ||
                    ev.conferenceData?.entryPoints?.find((ep) => ep.entryPointType === 'video')
                      ?.uri;
                  const startRaw = ev.start?.dateTime || ev.start?.date;
                  const startLabel = startRaw
                    ? new Date(startRaw).toLocaleString([], {
                        dateStyle: 'medium',
                        timeStyle: ev.start?.dateTime ? 'short' : undefined,
                      })
                    : 'Scheduled';
                  return (
                    <article
                      key={ev.id}
                      className="bg-card border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <h4 className="font-display font-bold text-sm text-white truncate">
                          {ev.summary || '(Untitled Event)'}
                        </h4>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400 font-mono tabular-nums">
                          <span className="inline-flex items-center gap-1 text-vybeCyan">
                            <Clock className="w-3.5 h-3.5" />
                            {startLabel}
                          </span>
                          {ev.location && (
                            <span className="inline-flex items-center gap-1 text-zinc-300 truncate max-w-[260px]">
                              <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                              <span className="truncate">{ev.location}</span>
                            </span>
                          )}
                        </div>
                        {ev.description && (
                          <p className="text-xs text-zinc-400 line-clamp-2">{ev.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {ev.location && onOpenLocationOnMap && (
                          <button
                            type="button"
                            onClick={() => onOpenLocationOnMap(ev.location!)}
                            className="px-3 py-1.5 min-h-[34px] rounded-xl bg-white/8 hover:bg-white/15 text-[11px] font-semibold text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5 text-vybeCyan" />
                            <span>Map</span>
                          </button>
                        )}
                        {meetUri && (
                          <a
                            href={meetUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 min-h-[34px] rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1 hover:bg-emerald-500/30"
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>Join Meet</span>
                          </a>
                        )}
                        <button
                          type="button"
                          aria-label={`Edit ${ev.summary || 'event'}`}
                          onClick={() => {
                            setEditingEvent(ev);
                            setEditSummary(ev.summary || '');
                            setEditLocation(ev.location || '');
                            setEditStart(toLocalInputValue(ev.start?.dateTime));
                            setEditEnd(toLocalInputValue(ev.end?.dateTime));
                          }}
                          className="w-9 h-9 rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${ev.summary || 'event'}`}
                          onClick={() => requestDeleteEvent(ev)}
                          className="w-9 h-9 rounded-xl bg-white/8 hover:bg-red-500/25 flex items-center justify-center text-zinc-300 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'meet' ? (
          /* GOOGLE MEET PANEL */
          <div className="space-y-4">
            <div className="bg-card border border-white/10 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-sm text-white">
                    Instant Creator Google Meet Studio
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Generate a real Google Meet room for co-host sessions, VIP fan calls, or collabs.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Meet room access policy"
                    value={meetAccessType}
                    onChange={(e) =>
                      setMeetAccessType(e.target.value as 'OPEN' | 'TRUSTED' | 'RESTRICTED')
                    }
                    className="bg-obsidian border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="TRUSTED">Trusted (Org + Knock)</option>
                    <option value="OPEN">Open Link Access</option>
                    <option value="RESTRICTED">Restricted Invite Only</option>
                  </select>
                  <button
                    type="button"
                    disabled={loadingMeet}
                    onClick={() => void handleCreateMeetRoom()}
                    className="px-4 py-2.5 min-h-[40px] rounded-xl vybe-gradient-bg text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Video className="w-4 h-4" />
                    <span>{loadingMeet ? 'Creating...' : 'Create Meet Room'}</span>
                  </button>
                </div>
              </div>

              {createdSpaces.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div className="text-[11px] font-bold text-zinc-400">Active Created Rooms</div>
                  {createdSpaces.map((space) => (
                    <div
                      key={space.name}
                      className="p-3.5 rounded-2xl bg-surface border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-vybeCyan">
                            {space.meetingCode}
                          </span>
                          <span className="text-[11px] text-zinc-400">
                            · {space.config?.accessType || 'TRUSTED'}
                          </span>
                        </div>
                        <div className="text-xs text-zinc-300 truncate">{space.meetingUri}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Change access for ${space.meetingCode}`}
                          value={space.config?.accessType || 'TRUSTED'}
                          onChange={(e) =>
                            requestChangeMeetAccess(
                              space,
                              e.target.value as 'OPEN' | 'TRUSTED' | 'RESTRICTED'
                            )
                          }
                          className="bg-card border border-white/15 rounded-xl px-2.5 py-1.5 text-[11px] text-white"
                        >
                          <option value="TRUSTED">Trusted</option>
                          <option value="OPEN">Open</option>
                          <option value="RESTRICTED">Restricted</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(space.meetingUri);
                            onShowToast?.('Meet link copied to clipboard', '🔗');
                          }}
                          className="px-3 py-1.5 min-h-[34px] rounded-xl bg-white/8 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </button>
                        <a
                          href={space.meetingUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-1.5 min-h-[34px] rounded-xl bg-vybePurple text-white text-xs font-extrabold inline-flex items-center gap-1 hover:brightness-110"
                        >
                          <span>Launch</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-4 space-y-2.5">
              <h3 className="font-display font-bold text-sm text-white">
                Recent Google Meet Conference History
              </h3>
              {conferenceRecords.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  No recent Google Meet sessions recorded yet for this account.
                </p>
              ) : (
                <div className="space-y-2">
                  {conferenceRecords.map((rec) => (
                    <div
                      key={rec.name}
                      className="p-3 rounded-xl bg-surface border border-white/10 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-mono text-zinc-200 truncate">{rec.name}</span>
                      <span className="text-zinc-400 font-mono tabular-nums shrink-0">
                        {rec.startTime ? new Date(rec.startTime).toLocaleDateString() : 'Logged'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* CONTACTS PANEL */
          <div className="space-y-4">
            {/* Phone Contacts Direct Permission Display & Sync Card */}
            <div className="bg-surface border border-vybeCyan/30 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-vybeCyan/15 border border-vybeCyan/30 flex items-center justify-center text-vybeCyan shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-sm text-white">
                      Phone Contacts (Direct Permission)
                    </h2>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Display contacts directly from your phone with permission, then optionally sync new ones to Google Contacts.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    ref={vcfInputRef}
                    type="file"
                    accept=".vcf,text/vcard,text/x-vcard"
                    onChange={(e) => void handleVCardFileUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => void handlePickFromPhoneContacts()}
                    className="px-3.5 py-2 min-h-[38px] rounded-xl bg-vybePurple text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Allow Phone Contacts</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => vcfInputRef.current?.click()}
                    className="px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-vybeCyan" />
                    <span>Import Phone .vcf</span>
                  </button>
                  {loadedPhoneContacts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openPhoneSyncPreview(loadedPhoneContacts)}
                      className="px-3.5 py-2 min-h-[38px] rounded-xl bg-vybePurple text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Sync {loadedPhoneContacts.length} to Google</span>
                    </button>
                  )}
                  {contacts.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportContactsVCard}
                      title="Download Google Contacts as .vcf to save to your phone"
                      className="px-3 py-2 min-h-[38px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Save to Phone (.vcf)</span>
                    </button>
                  )}
                </div>
              </div>
              {phoneSyncStatusMsg && (
                <div className="p-2.5 rounded-xl bg-vybeCyan/10 border border-vybeCyan/25 text-[11px] text-zinc-200 flex items-center justify-between gap-2">
                  <span>{phoneSyncStatusMsg}</span>
                  <button
                    type="button"
                    onClick={() => setPhoneSyncStatusMsg(null)}
                    className="text-zinc-400 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {loadedPhoneContacts.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-vybeCyan uppercase tracking-wide">
                      Displayed from Your Phone ({loadedPhoneContacts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setLoadedPhoneContacts([])}
                      className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Clear Phone List
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {loadedPhoneContacts
                      .filter((p) => {
                        const q = contactSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          p.displayName.toLowerCase().includes(q) ||
                          (p.phone || '').toLowerCase().includes(q) ||
                          (p.email || '').toLowerCase().includes(q)
                        );
                      })
                      .map((person) => {
                        const alreadyInGoogle = Boolean(
                          findMatchingGoogleContact(person, contacts)
                        );
                        return (
                          <article
                            key={person.id}
                            className="bg-card border border-white/10 rounded-2xl p-3.5 flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-display font-bold text-sm text-white truncate">
                                  {person.displayName}
                                </span>
                                {alreadyInGoogle && (
                                  <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/15 px-1.5 py-0.5 rounded">
                                    Synced
                                  </span>
                                )}
                              </div>
                              {person.phone && (
                                <div className="text-xs text-vybeCyan font-mono tabular-nums">
                                  {person.phone}
                                </div>
                              )}
                              {person.email && (
                                <div className="text-[11px] text-zinc-400 truncate">
                                  {person.email}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {person.email && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEventSummary(`Collab Session with ${person.displayName}`);
                                    setEventAttendees((prev) =>
                                      prev ? `${prev}, ${person.email}` : person.email || ''
                                    );
                                    setEventWithMeet(true);
                                    setShowCreateEvent(true);
                                    setActiveTab('calendar');
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-vybeCyan/15 text-vybeCyan text-[11px] font-bold hover:bg-vybeCyan/25 cursor-pointer"
                                >
                                  Invite
                                </button>
                              )}
                              {person.phone && (
                                <a
                                  href={`tel:${person.phone.replace(/[^\d+]/g, '')}`}
                                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white"
                                >
                                  Call
                                </a>
                              )}
                            </div>
                          </article>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-card border border-white/10 rounded-2xl p-3.5 flex items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={contactSearch}
                  onChange={(e) => {
                    const q = e.target.value;
                    setContactSearch(q);
                    if (accessToken) {
                      void loadContactsData(accessToken, q);
                    }
                  }}
                  placeholder="Search phone & Google Contacts by name, email, or phone..."
                  className="w-full bg-obsidian border border-white/15 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-vybeCyan"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowCreateContact((s) => !s)}
                className="px-3 py-2 min-h-[36px] rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-zinc-300 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Manual Entry</span>
              </button>
            </div>

            {showCreateContact && (
              <form
                onSubmit={(e) => void handleCreateContactSubmit(e)}
                className="bg-surface border border-white/15 rounded-2xl p-4 space-y-3"
              >
                <h3 className="font-display font-bold text-sm text-white">New Google Contact</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={newGivenName}
                    onChange={(e) => setNewGivenName(e.target.value)}
                    placeholder="First name *"
                    className="bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newFamilyName}
                    onChange={(e) => setNewFamilyName(e.target.value)}
                    placeholder="Last name"
                    className="bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
                  />
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Email address"
                    className="bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
                  />
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="Phone number"
                    className="bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
                  />
                </div>
                <input
                  type="text"
                  value={newOrg}
                  onChange={(e) => setNewOrg(e.target.value)}
                  placeholder="Studio / Organization (optional)"
                  className="w-full bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateContact(false)}
                    className="px-4 py-2 rounded-xl bg-white/5 text-xs text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loadingContacts}
                    className="px-5 py-2 rounded-xl bg-vybePurple text-white text-xs font-extrabold cursor-pointer"
                  >
                    Save Contact
                  </button>
                </div>
              </form>
            )}

            {loadingContacts && contacts.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-400">
                Loading Google Contacts...
              </div>
            ) : contacts.length === 0 ? (
              <div className="bg-card border border-white/10 rounded-2xl p-8 text-center space-y-2">
                <Users className="w-8 h-8 text-zinc-500 mx-auto" />
                <p className="text-sm font-bold text-white">No contacts matched</p>
                <p className="text-xs text-zinc-400">
                  Add collaborator contacts above to invite them into Calendar events or Meet rooms.
                </p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {contacts.map((person) => {
                  const displayName =
                    person.names?.[0]?.displayName ||
                    person.emailAddresses?.[0]?.value ||
                    'Unnamed Contact';
                  const email = person.emailAddresses?.[0]?.value || '';
                  const phone = person.phoneNumbers?.[0]?.value || '';
                  const org = person.organizations?.[0]?.name || '';
                  return (
                    <article
                      key={person.resourceName}
                      className="bg-card border border-white/10 rounded-2xl p-4 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <h4 className="font-display font-bold text-sm text-white truncate">
                          {displayName}
                        </h4>
                        {org && <div className="text-[11px] text-vybeCyan truncate">{org}</div>}
                        {email && <div className="text-xs text-zinc-300 truncate">{email}</div>}
                        {phone && (
                          <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                            {phone}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {email && (
                          <button
                            type="button"
                            title="Invite to Calendar & Meet"
                            onClick={() => {
                              setEventSummary(`Collab Session with ${displayName}`);
                              setEventAttendees((prev) => (prev ? `${prev}, ${email}` : email));
                              setEventWithMeet(true);
                              setShowCreateEvent(true);
                              setActiveTab('calendar');
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-vybeCyan/15 text-vybeCyan text-[11px] font-bold hover:bg-vybeCyan/25 cursor-pointer"
                          >
                            Invite
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Edit ${displayName}`}
                          onClick={() => {
                            setEditingContact(person);
                            setEditGivenName(person.names?.[0]?.givenName || displayName);
                            setEditFamilyName(person.names?.[0]?.familyName || '');
                            setEditContactEmail(email);
                            setEditContactPhone(phone);
                          }}
                          className="w-8 h-8 rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${displayName}`}
                          onClick={() => requestDeleteContact(person)}
                          className="w-8 h-8 rounded-xl bg-white/8 hover:bg-red-500/25 flex items-center justify-center text-zinc-300 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Event Modal (triggers explicit confirmation dialog before PATCH) */}
      {editingEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Google Calendar Event"
        >
          <form
            onSubmit={requestUpdateEvent}
            className="w-full max-w-md bg-surface border border-white/15 rounded-3xl p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-white">
                Edit Calendar Event
              </h3>
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={editSummary}
              onChange={(e) => setEditSummary(e.target.value)}
              placeholder="Event title"
              className="w-full bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value)}
              placeholder="Location"
              className="w-full bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="datetime-local"
                value={editStart}
                onChange={(e) => setEditStart(e.target.value)}
                className="w-full bg-card border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white font-mono tabular-nums"
              />
              <input
                type="datetime-local"
                value={editEnd}
                onChange={(e) => setEditEnd(e.target.value)}
                className="w-full bg-card border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white font-mono tabular-nums"
              />
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-vybePurple text-white text-xs font-extrabold cursor-pointer"
              >
                Review Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Contact Modal (triggers explicit confirmation dialog before PATCH) */}
      {editingContact && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Google Contact"
        >
          <form
            onSubmit={requestUpdateContact}
            className="w-full max-w-md bg-surface border border-white/15 rounded-3xl p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-white">
                Edit Google Contact
              </h3>
              <button
                type="button"
                onClick={() => setEditingContact(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={editGivenName}
                onChange={(e) => setEditGivenName(e.target.value)}
                placeholder="First name"
                className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={editFamilyName}
                onChange={(e) => setEditFamilyName(e.target.value)}
                placeholder="Last name"
                className="bg-card border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
            <input
              type="email"
              value={editContactEmail}
              onChange={(e) => setEditContactEmail(e.target.value)}
              placeholder="Email address"
              className="w-full bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
            />
            <input
              type="tel"
              value={editContactPhone}
              onChange={(e) => setEditContactPhone(e.target.value)}
              placeholder="Phone number"
              className="w-full bg-card border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
            />
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingContact(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-vybePurple text-white text-xs font-extrabold cursor-pointer"
              >
                Review Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Confirmation & Preview Dialog for Syncing Phone Contacts to Google Contacts */}
      {phoneSyncPreviewOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Review Phone Contacts Sync"
        >
          <div className="w-full max-w-lg bg-surface border border-white/15 rounded-3xl p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-extrabold text-base text-white">
                  Sync Phone Contacts to Google Contacts?
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Review the contacts found on your phone. Matching entries already in your Google
                  Contacts are automatically unchecked to avoid duplicates.
                </p>
              </div>
              <button
                type="button"
                disabled={phoneSyncBusy}
                onClick={() => setPhoneSyncPreviewOpen(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-300 border-y border-white/10 py-2">
              <span className="font-mono tabular-nums">
                {Object.values(phoneSyncSelectedIds).filter(Boolean).length} of{' '}
                {phoneSyncCandidates.length} selected
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    phoneSyncCandidates.forEach((c) => {
                      next[c.id] = !findMatchingGoogleContact(c, contacts);
                    });
                    setPhoneSyncSelectedIds(next);
                  }}
                  className="text-vybeCyan font-semibold hover:underline cursor-pointer"
                >
                  Select New Only
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    phoneSyncCandidates.forEach((c) => {
                      next[c.id] = false;
                    });
                    setPhoneSyncSelectedIds(next);
                  }}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {phoneSyncCandidates.map((item) => {
                const isDup = Boolean(findMatchingGoogleContact(item, contacts));
                const checked = Boolean(phoneSyncSelectedIds[item.id]);
                return (
                  <label
                    key={item.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer transition ${
                      checked
                        ? 'bg-vybeCyan/10 border-vybeCyan/40'
                        : 'bg-card border-white/10 opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-vybePurple border-vybePurple text-white'
                            : 'border-white/25 bg-obsidian'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={phoneSyncBusy}
                        onChange={(e) =>
                          setPhoneSyncSelectedIds((prev) => ({
                            ...prev,
                            [item.id]: e.target.checked,
                          }))
                        }
                        className="sr-only"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {item.displayName}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {[item.phone, item.email, item.organization].filter(Boolean).join(' · ') ||
                            'No phone or email'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                        isDup
                          ? 'bg-white/10 text-zinc-400'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {isDup ? 'Already synced' : 'New'}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={phoneSyncBusy}
                onClick={() => setPhoneSyncPreviewOpen(false)}
                className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  phoneSyncBusy ||
                  Object.values(phoneSyncSelectedIds).filter(Boolean).length === 0
                }
                onClick={() => void handleConfirmPhoneSync()}
                className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-vybePurple text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {phoneSyncBusy && phoneSyncProgress
                  ? `Syncing ${phoneSyncProgress.done}/${phoneSyncProgress.total}...`
                  : `Confirm Sync (${
                      Object.values(phoneSyncSelectedIds).filter(Boolean).length
                    })`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Dialog for all Calendar, Meet & Contact updates/deletes */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={confirmModal.title}
        >
          <div className="w-full max-w-sm bg-surface border border-white/15 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  confirmModal.destructive
                    ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                    : 'bg-vybeCyan/15 text-vybeCyan border border-vybeCyan/30'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-extrabold text-sm text-white">
                  {confirmModal.title}
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  {confirmModal.description}
                </p>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmModal(null)}
                className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void runWithConfirm()}
                className={`flex-1 py-2.5 min-h-[42px] rounded-xl text-xs font-extrabold cursor-pointer ${
                  confirmModal.destructive
                    ? 'bg-rose-500 text-white'
                    : 'bg-vybePurple text-white'
                }`}
              >
                {confirmBusy ? 'Working...' : confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
