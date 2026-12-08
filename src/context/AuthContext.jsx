import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getNextLinearId } from '../lib/idUtils';
import { getTodayIST, toISTDateStr, getISTWeekday } from '../lib/timeUtils';
import { parseInstrumentsList, parseTenuresList, packInstrumentWithMeta, unpackProfileMeta, normalizeClubRole } from '../lib/profileUtils';

const AuthContext = createContext();

export const isUserInBand = (band, user) => {
  if (!band || !user) return false;
  const userReg = (user.regNumber || '').trim().toUpperCase();
  const userName = (user.name || '').trim().toLowerCase();
  const userKey = (user.secretKey || user.id || '').trim();

  // 1. Leader / Made by check
  const leader = (band.leader || band.madeBy || '').trim().toLowerCase();
  if (userName && leader && userName === leader) return true;

  // 2. Register number match
  if (userReg) {
    if ((band.registerNumbers || []).some(r => (r || '').trim().toUpperCase() === userReg)) return true;
    if ((band.members || []).some(m => (m.reg || '').trim().toUpperCase() === userReg)) return true;
  }

  // 3. Secret Key match
  if (userKey) {
    if ((band.secretKeys || []).some(k => (k || '').trim() === userKey)) return true;
    if ((band.members || []).some(m => (m.key || '').trim() === userKey)) return true;
  }

  // 4. Member name match as fallback
  if (userName) {
    if ((band.memberNames || []).some(n => (n || '').trim().toLowerCase() === userName)) return true;
    if ((band.members || []).some(m => (m.name || '').trim().toLowerCase() === userName)) return true;
  }

  return false;
};

// Cross-tab broadcast channel for instant multi-tab client synchronization
const syncBroadcast = typeof window !== 'undefined' && 'BroadcastChannel' in window
  ? new BroadcastChannel('vitc_music_club_sync')
  : null;

const notifyCrossTab = (type) => {
  if (syncBroadcast) {
    try {
      syncBroadcast.postMessage({ type, timestamp: Date.now() });
    } catch {}
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("vitc_music_user");
      const parsed = saved ? JSON.parse(saved) : null;
      if (parsed) {
        const isVerified = Boolean(parsed.verified === true || parsed.verified === 'Verified' || parsed.is_verified);
        const isAdmin = Boolean(parsed.isAdmin || parsed.is_admin || parsed.type === 'Admin');
        if (!isVerified && !isAdmin) {
          localStorage.removeItem("vitc_music_user");
          return null;
        }
      }
      return parsed;
    } catch {
      return null;
    }
  });

  // Admin access is strictly derived from user's verified privileges in database (no demo switch)
  const isAdmin = Boolean(user && (user.isAdmin || user.is_admin || user.type === 'Admin'));

  const [bands, setBands] = useState(() => {
    try {
      const saved = localStorage.getItem("vitc_music_bands");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [bookings, setBookings] = useState(() => {
    try {
      const saved = localStorage.getItem("vitc_music_bookings");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [instrumentRequests, setInstrumentRequests] = useState(() => {
    try {
      const saved = localStorage.getItem("vitc_music_instruments");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [instruments, setInstruments] = useState(() => {
    try {
      const saved = localStorage.getItem("vitc_music_instruments_inventory");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [submissions, setSubmissions] = useState(() => {
    try {
      const saved = localStorage.getItem("vitc_music_submissions");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [allUsers, setAllUsers] = useState(() => {
    try {
      const saved = localStorage.getItem("vitc_music_all_users");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [toast, setToast] = useState(null);
  const [isRecoveryMode, setIsRecoveryMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.location.hash.includes('type=recovery') || window.location.search.includes('type=recovery');
    }
    return false;
  });

  const showToast = (message, type = "success") => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // ---------------- FETCH LIVE DATA FROM SUPABASE ----------------
  const fetchLiveBookings = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    try {
      const { data, error } = await supabase
        .from('slot_bookings')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('[Supabase] slot_bookings read error:', error.message);
        return;
      }

      if (data) {
        const formatted = data.map(b => ({
          id: b.id,
          date: b.slot_date,
          day: getISTWeekday(b.slot_date),
          timeSlot: b.time_slot,
          bookingMode: b.band_name ? 'Bands' : (b.block_reason ? 'Block' : 'Self'),
          bandName: b.band_name,
          bookerName: b.booker_name,
          bookerReg: b.booker_reg,
          blockReason: b.block_reason,
          membersInfo: b.members_info,
          status: (b.status === 'Rejected' || b.status === 'Declined') ? 'Declined' : b.status,
          createdAt: toISTDateStr(b.created_at),
          createdAtTimestamp: b.created_at || '',
          approvedAt: b.approved_at ? toISTDateStr(b.approved_at) : (b.status === 'Approved' ? toISTDateStr(b.created_at) : ''),
          approvedBy: b.approved_by || '',
          approverRole: b.approver_role || ''
        }));
        setBookings(formatted);
        console.log(`%c[Supabase] Synced ${data.length} slot bookings`, 'color: #38bdf8');
      }
    } catch (err) {
      console.error('[Supabase] slot_bookings exception:', err);
    }
  }, []);

  const fetchLiveBands = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    try {
      const { data, error } = await supabase
        .from('bands')
        .select('*, band_members(*)')
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('[Supabase] bands read error:', error.message);
        return;
      }

      if (data) {
        const formatted = data.map(b => ({
          id: b.id,
          name: b.name,
          genre: b.genre || 'Rock / Fusion',
          leader: b.leader_name,
          madeBy: b.leader_name,
          status: b.status || 'Approved',
          createdAt: b.created_at?.split('T')[0] || '',
          createdAtTimestamp: b.created_at || '',
          memberCount: (b.band_members || []).length || 1,
          members: (b.band_members || []).map(m => ({
            name: m.member_name,
            reg: m.register_number,
            key: m.secret_key || ''
          })),
          memberNames: (b.band_members || []).map(m => m.member_name),
          registerNumbers: (b.band_members || []).map(m => m.register_number),
          secretKeys: (b.band_members || []).map(m => m.secret_key || '')
        }));
        setBands(formatted);
        console.log(`%c[Supabase] Synced ${data.length} bands`, 'color: #38bdf8');
      }
    } catch (err) {
      console.error('[Supabase] bands exception:', err);
    }
  }, []);

  const fetchLiveUsers = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('[Supabase] profiles read error:', error.message);
        return;
      }

      if (data) {
        const formatted = data.map(u => {
          const { areaOfInterest, contactNumber } = unpackProfileMeta(u);
          const instruments = parseInstrumentsList(u.instrument);
          const coreTenures = parseTenuresList(u.core_tenure);
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            regNumber: u.reg_number,
            role: normalizeClubRole(u.role),
            instrument: instruments.join(', '),
            instruments,
            coreTenures,
            coreTenure: coreTenures.join(', '),
            areaOfInterest,
            contactNumber,
            type: u.is_admin ? 'Admin' : 'User',
            verified: u.is_verified ? 'Verified' : 'Unverified',
            secretKey: u.secret_key
          };
        });
        setAllUsers(formatted);
        console.log(`%c[Supabase] Synced ${data.length} profiles`, 'color: #38bdf8');
      }
    } catch (err) {
      console.error('[Supabase] profiles exception:', err);
    }
  }, []);

  const fetchLiveInstrumentRequests = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    try {
      const { data, error } = await supabase
        .from('instrument_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('[Supabase] instrument_requests read error:', error.message);
        return;
      }

      if (data) {
        const formatted = data.map(r => {
          let rawEvent = r.event_name || 'Music Club Practice';
          let meta = {};
          const metaMatch = rawEvent.match(/\n?\[META\]([\s\S]*?)\[\/META\]$/);
          if (metaMatch) {
            try {
              meta = JSON.parse(metaMatch[1]);
              rawEvent = rawEvent.slice(0, metaMatch.index).trim() || 'Music Club Practice';
            } catch {
              // Ignore malformed meta
            }
          }

          const namesArr = (r.instrument_name || '').split(',').map(s => s.trim()).filter(Boolean);
          const codesArr = (r.instrument_code || '').split(',').map(s => s.trim());
          const instrumentsList = Array.isArray(meta.instruments) && meta.instruments.length > 0
            ? meta.instruments
            : namesArr.map((name, idx) => ({ name, code: codesArr[idx] || '' }));

          return {
            id: r.id,
            instrumentName: r.instrument_name,
            instrumentCode: r.instrument_code,
            instruments: instrumentsList,
            borrowDate: r.borrow_date,
            returnDate: r.return_date,
            borrowTime: meta.borrowTime || '5:30 PM',
            returnTime: meta.returnTime || '10:00 AM',
            purpose: rawEvent,
            status: r.status,
            requester: r.booker_name,
            requesterName: r.booker_name,
            requesterClub: meta.requesterClub || '',
            contactNumber: meta.contactNumber || '',
            regNumber: r.booker_reg,
            createdAt: toISTDateStr(r.created_at),
            createdAtTimestamp: r.created_at || '',
            approvedAt: r.status === 'Approved' ? toISTDateStr(r.created_at) : '',
            approvedBy: meta.approvedBy || '',
            approverRole: meta.approverRole || ''
          };
        });
        setInstrumentRequests(formatted);
        console.log(`%c[Supabase] Synced ${data.length} instrument requests`, 'color: #38bdf8');
      }
    } catch (err) {
      console.error('[Supabase] instrument_requests exception:', err);
    }
  }, []);

  const fetchLiveInstruments = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    try {
      const { data, error } = await supabase
        .from('instruments')
        .select('*')
        .order('name', { ascending: true });

      if (error) {
        console.warn('[Supabase] instruments read error:', error.message);
        return;
      }

      if (data) {
        const formatted = data.map(i => ({
          id: i.id,
          name: i.name,
          category: i.category,
          code: i.code,
          location: i.location || 'Music Room',
          condition: i.condition || 'Good',
          available: i.available !== false,
          image: i.image || '',
          createdAt: i.created_at?.split('T')[0] || ''
        }));
        setInstruments(formatted);
        console.log(`%c[Supabase] Synced ${data.length} instruments`, 'color: #38bdf8');
      }
    } catch (err) {
      console.error('[Supabase] instruments exception:', err);
    }
  }, []);

  const fetchLiveSubmissions = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    try {
      const { data, error } = await supabase
        .from('submissions')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('[Supabase] submissions read error:', error.message);
        return;
      }

      if (data) {
        const formatted = data.map(s => ({
          id: s.id,
          eventName: s.event_name || '',
          bandId: s.band_id || '',
          bandName: s.band_name || '',
          membersInfo: Array.isArray(s.members_info) ? s.members_info : [],
          repName: s.rep_name || '',
          repContact: s.rep_contact || '',
          repReg: s.rep_reg || '',
          driveLink: s.drive_link || '',
          setlist: s.setlist || '',
          submittedBy: s.submitted_by || '',
          createdAt: toISTDateStr(s.created_at),
          createdAtTimestamp: s.created_at || ''
        }));
        setSubmissions(formatted);
      }
    } catch (err) {
      console.error('[Supabase] submissions exception:', err);
    }
  }, []);

  const refreshAllLiveData = useCallback(async () => {
    await Promise.allSettled([
      fetchLiveBookings(),
      fetchLiveBands(),
      fetchLiveUsers(),
      fetchLiveInstrumentRequests(),
      fetchLiveInstruments(),
      fetchLiveSubmissions()
    ]);
  }, [fetchLiveBookings, fetchLiveBands, fetchLiveUsers, fetchLiveInstrumentRequests, fetchLiveInstruments, fetchLiveSubmissions]);

  // Initial load and Realtime Subscriptions
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    // Surface any Supabase auth redirect error (e.g. expired or already-used confirmation link)
    if (typeof window !== 'undefined') {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const queryParams = new URLSearchParams(window.location.search);
      const authErrorDesc = hashParams.get('error_description') || queryParams.get('error_description');
      if (authErrorDesc) {
        const cleanMsg = decodeURIComponent(authErrorDesc).replace(/\+/g, ' ');
        const friendlyMsg = /expired|invalid/i.test(cleanMsg)
          ? 'Email confirmation link expired or already used. Open Member Login and click "Resend Confirmation Email" to get a new link.'
          : cleanMsg;
        showToast(friendlyMsg, 'error');
      }
    }

    // Load user session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadUserProfile(session.user.id, session.user.email);
      }
    });

    const { data: { subscription: authListener } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      }
      if (session?.user) {
        loadUserProfile(session.user.id, session.user.email);
      } else if (!localStorage.getItem("vitc_music_user")) {
        setUser(null);
      }
    });

    // Initial fetch of all tables
    refreshAllLiveData();

    // Cross-tab broadcast listener for instant sync
    if (syncBroadcast) {
      syncBroadcast.onmessage = (event) => {
        if (event.data?.type === 'bookings') {
          fetchLiveBookings();
        } else {
          refreshAllLiveData();
        }
      };
    }

    // Auto-refresh when user focuses window or switches back to tab
    const handleFocus = () => {
      fetchLiveBookings();
      fetchLiveUsers();
    };
    window.addEventListener('focus', handleFocus);

    // Periodic heartbeat polling every 12 seconds while page is visible
    const pollInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchLiveBookings();
      }
    }, 12000);

    // Realtime listeners
    const channel = supabase
      .channel('schema_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'slot_bookings' }, () => {
        fetchLiveBookings();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bands' }, () => {
        fetchLiveBands();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'band_members' }, () => {
        fetchLiveBands();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        fetchLiveUsers();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'instrument_requests' }, () => {
        fetchLiveInstrumentRequests();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'instruments' }, () => {
        fetchLiveInstruments();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions' }, () => {
        fetchLiveSubmissions();
      })
      .subscribe((status, err) => {
        if (err) console.warn('[Supabase Realtime] subscription issue:', err);
      });

    return () => {
      authListener?.unsubscribe();
      supabase.removeChannel(channel);
      window.removeEventListener('focus', handleFocus);
      clearInterval(pollInterval);
    };
  }, [refreshAllLiveData, fetchLiveBookings, fetchLiveBands, fetchLiveUsers, fetchLiveInstrumentRequests, fetchLiveInstruments, fetchLiveSubmissions]);

  const loadUserProfile = async (userId, userEmail) => {
    if (!supabase) return;
    try {
      let query = supabase.from('profiles').select('*');
      if (userEmail) {
        query = query.or(`id.eq.${userId},user_id.eq.${userId},email.eq.${userEmail}`);
      } else {
        query = query.or(`id.eq.${userId},user_id.eq.${userId}`);
      }
      const { data, error } = await query.maybeSingle();

      if (error) {
        console.warn("Could not load Supabase profile:", error);
        return;
      }

      if (data) {
        const isVerified = Boolean(data.is_verified);
        const isAdmin = Boolean(data.is_admin);

        // Non-verified, non-admin members cannot log in or maintain a session
        if (!isVerified && !isAdmin) {
          console.warn("Blocked unverified member session:", data.email);
          await supabase.auth.signOut();
          setUser(null);
          localStorage.removeItem("vitc_music_user");
          showToast("Your account is not yet verified. Please ask an admin for approval.", "error");
          return;
        }

        const { areaOfInterest, contactNumber } = unpackProfileMeta(data);
        const instruments = parseInstrumentsList(data.instrument);
        const coreTenures = parseTenuresList(data.core_tenure);
        const profile = {
          id: data.id,
          name: data.name,
          email: data.email,
          regNumber: data.reg_number,
          role: normalizeClubRole(data.role),
          instrument: instruments.join(', '),
          instruments,
          coreTenures,
          coreTenure: coreTenures.join(', '),
          areaOfInterest,
          contactNumber,
          secretKey: data.secret_key,
          verified: data.is_verified,
          isAdmin: isAdmin
        };
        setUser(profile);
      }
    } catch (err) {
      console.warn("Could not load Supabase profile:", err);
    }
  };

  // Local persistence sync
  useEffect(() => {
    if (user) {
      localStorage.setItem("vitc_music_user", JSON.stringify(user));
    } else {
      localStorage.removeItem("vitc_music_user");
    }
  }, [user]);

  useEffect(() => {
    localStorage.setItem("vitc_music_bands", JSON.stringify(bands));
  }, [bands]);

  useEffect(() => {
    localStorage.setItem("vitc_music_bookings", JSON.stringify(bookings));
  }, [bookings]);

  useEffect(() => {
    localStorage.setItem("vitc_music_instruments", JSON.stringify(instrumentRequests));
  }, [instrumentRequests]);

  useEffect(() => {
    localStorage.setItem("vitc_music_instruments_inventory", JSON.stringify(instruments));
  }, [instruments]);

  useEffect(() => {
    localStorage.setItem("vitc_music_all_users", JSON.stringify(allUsers));
  }, [allUsers]);

  useEffect(() => {
    localStorage.setItem("vitc_music_submissions", JSON.stringify(submissions));
  }, [submissions]);

  // Keep active logged-in user profile synced whenever allUsers updates from admin edits or Supabase Realtime
  useEffect(() => {
    if (!user || !Array.isArray(allUsers) || allUsers.length === 0) return;
    const matched = allUsers.find(
      u => u.id === user.id || (user.email && u.email?.toLowerCase() === user.email.toLowerCase())
    );
    if (!matched) return;

    const nextIsAdmin = matched.type === 'Admin';
    const nextVerified = matched.verified === 'Verified';
    const nextRole = normalizeClubRole(matched.role);
    const nextName = matched.name || user.name;
    const nextEmail = matched.email || user.email;
    const nextReg = matched.regNumber ?? user.regNumber;
    const nextSecretKey = matched.secretKey || user.secretKey;
    const nextInstruments = matched.instruments || parseInstrumentsList(matched.instrument);
    const nextInstrumentStr = nextInstruments.join(', ');
    const nextCoreTenures = matched.coreTenures || parseTenuresList(matched.coreTenure);
    const nextCoreTenureStr = nextCoreTenures.join(', ');
    const nextAreaOfInterest = matched.areaOfInterest ?? user.areaOfInterest ?? '';
    const nextContactNumber = matched.contactNumber ?? user.contactNumber ?? '';

    if (
      user.role !== nextRole ||
      user.name !== nextName ||
      user.email !== nextEmail ||
      user.regNumber !== nextReg ||
      user.secretKey !== nextSecretKey ||
      (user.instrument || '') !== nextInstrumentStr ||
      (user.coreTenure || '') !== nextCoreTenureStr ||
      (user.areaOfInterest || '') !== nextAreaOfInterest ||
      (user.contactNumber || '') !== nextContactNumber ||
      Boolean(user.isAdmin) !== nextIsAdmin ||
      Boolean(user.verified) !== nextVerified
    ) {
      setUser(prev => prev ? {
        ...prev,
        name: nextName,
        email: nextEmail,
        regNumber: nextReg,
        role: nextRole,
        instrument: nextInstrumentStr,
        instruments: nextInstruments,
        coreTenures: nextCoreTenures,
        coreTenure: nextCoreTenureStr,
        areaOfInterest: nextAreaOfInterest,
        contactNumber: nextContactNumber,
        secretKey: nextSecretKey,
        isAdmin: nextIsAdmin,
        verified: nextVerified
      } : null);
    }
  }, [allUsers, user]);

  const loginAsDemo = () => {
    showToast("Demo account is disabled for production deployment. Please sign in or register.", "info");
  };

  const loginWithCredentials = async (userData) => {
    if (isSupabaseConfigured && supabase && userData.email && userData.password) {
      try {
        if (userData.isSignUp) {
          const redirectOrigin = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
          const { data, error } = await supabase.auth.signUp({
            email: userData.email,
            password: userData.password,
            options: {
              emailRedirectTo: redirectOrigin,
              data: {
                name: userData.name,
                reg_number: userData.regNumber,
                role: 'Core',
                core_tenure: parseTenuresList(userData.coreTenures || userData.coreTenure).join(', '),
                instrument: packInstrumentWithMeta(userData.instruments || userData.instrument, {
                  areaOfInterest: userData.areaOfInterest || '',
                  contactNumber: userData.contactNumber || ''
                })
              }
            }
          });
          if (error) throw error;

          // Ensure unverified user is logged out immediately so they cannot enter portal
          await supabase.auth.signOut();
          setUser(null);
          localStorage.removeItem("vitc_music_user");

          showToast("Account created! Check your VIT Gmail (including Spam) to confirm your email, then wait for admin approval.", "info");
          return { success: true, pendingApproval: true };
        } else {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: userData.email,
            password: userData.password
          });
          if (error) {
            const rawMsg = error.message || '';
            if (/email not confirmed/i.test(rawMsg)) {
              const confirmMsg = "Email not confirmed yet. Check your VIT Gmail inbox (and Spam/Promotions) — if you already clicked the link or it expired, click 'Resend Confirmation Email' below and open the new link in your browser.";
              showToast(confirmMsg, "error");
              return { error: confirmMsg, code: 'email_not_confirmed' };
            }
            if (/invalid login credentials/i.test(rawMsg)) {
              const credsMsg = "Invalid email or password. Make sure you confirmed your email in VIT Gmail and your account is approved by an admin.";
              showToast(credsMsg, "error");
              return { error: credsMsg };
            }
            throw error;
          }

          // Check if user is verified in profiles table
          let profile = null;
          if (data?.user) {
            const { data: profData } = await supabase
              .from('profiles')
              .select('*')
              .or(`id.eq.${data.user.id},user_id.eq.${data.user.id},email.eq.${data.user.email}`)
              .maybeSingle();
            profile = profData;
          }

          const isVerified = Boolean(profile?.is_verified);
          const isAdmin = Boolean(profile?.is_admin);

          if (!profile || (!isVerified && !isAdmin)) {
            // Reject unverified login immediately
            await supabase.auth.signOut();
            setUser(null);
            localStorage.removeItem("vitc_music_user");
            const unverifiedMsg = "Your account is not yet verified. Please ask an admin for approval.";
            showToast(unverifiedMsg, "error");
            return { error: unverifiedMsg };
          }

          const { areaOfInterest, contactNumber } = unpackProfileMeta(profile);
          const instruments = parseInstrumentsList(profile.instrument);
          const coreTenures = parseTenuresList(profile.core_tenure);
          const loadedUser = {
            id: profile.id,
            name: profile.name,
            email: profile.email,
            regNumber: profile.reg_number,
            role: normalizeClubRole(profile.role),
            instrument: instruments.join(', '),
            instruments,
            coreTenures,
            coreTenure: coreTenures.join(', '),
            areaOfInterest,
            contactNumber,
            secretKey: profile.secret_key,
            verified: profile.is_verified,
            isAdmin: isAdmin
          };
          setUser(loadedUser);
          showToast(`Welcome back, ${loadedUser.name}!`);
          return { success: true, user: loadedUser };
        }
      } catch (err) {
        showToast(err.message || "Authentication failed", "error");
        return { error: err.message || "Authentication failed" };
      }
    }

    // Offline / Local fallback with provided user data
    if (allUsers.length > 0) {
      const existing = allUsers.find(u => 
        u.email?.toLowerCase() === userData.email?.toLowerCase() || 
        (userData.regNumber && u.regNumber === userData.regNumber)
      );
      if (existing) {
        if (existing.verified !== 'Verified' && existing.type !== 'Admin') {
          const unverifiedMsg = "Your account is not yet verified. Please ask an admin for approval.";
          showToast(unverifiedMsg, "error");
          return { error: unverifiedMsg };
        }
      } else if (!userData.isSignUp) {
        const notFoundMsg = "Account not found or not yet approved. Please register or contact an admin.";
        showToast(notFoundMsg, "error");
        return { error: notFoundMsg };
      }
    }

    if (userData.isSignUp) {
      showToast("Account created! Please ask an admin for approval.", "info");
      return { success: true, pendingApproval: true };
    }

    const newUser = {
      id: `USR-VITC-${Date.now().toString().slice(-4)}`,
      name: userData.name || "Club Member",
      email: userData.email,
      regNumber: userData.regNumber || "",
      role: userData.role || "Active Member",
      instrument: "Musician",
      yearOfStudy: "B.Tech",
      joinedYear: new Date().getFullYear().toString(),
      secretKey: Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2),
      verified: true,
      isAdmin: false
    };
    setUser(newUser);
    showToast(`Welcome to VITC Music Club, ${newUser.name}!`);
    return { success: true, user: newUser };
  };

  const logout = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    localStorage.removeItem("vitc_music_user");
    localStorage.removeItem("vitc_music_is_admin");
    showToast("Signed out of Member Portal", "info");
  };

  const sendPasswordResetEmail = async (email) => {
    if (!email || !email.trim()) {
      showToast("Please enter your registered email address.", "error");
      return { error: "Please enter your registered email address." };
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const redirectOrigin = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: redirectOrigin
        });
        if (error) throw error;
        showToast("Password reset link sent! Check your VIT Gmail inbox & Spam folder.", "info");
        return { success: true };
      } catch (err) {
        console.error("Password reset error:", err);
        showToast(err.message || "Failed to send reset email", "error");
        return { error: err.message || "Failed to send reset email" };
      }
    } else {
      const offlineMsg = "Supabase is not configured. Password reset is only available when connected to database.";
      showToast(offlineMsg, "error");
      return { error: offlineMsg };
    }
  };

  const resendConfirmationEmail = async (email) => {
    if (!email || !email.trim()) {
      const msg = "Please enter your registered VIT Gmail address first.";
      showToast(msg, "error");
      return { error: msg };
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const redirectOrigin = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email: email.trim(),
          options: { emailRedirectTo: redirectOrigin }
        });
        if (error) throw error;
        showToast("Confirmation email resent! Check your VIT Gmail inbox & Spam folder.", "info");
        return { success: true };
      } catch (err) {
        console.error("Resend confirmation error:", err);
        showToast(err.message || "Failed to resend confirmation email", "error");
        return { error: err.message || "Failed to resend confirmation email" };
      }
    } else {
      const offlineMsg = "Supabase is not configured.";
      showToast(offlineMsg, "error");
      return { error: offlineMsg };
    }
  };

  const updateUserPassword = async (newPassword) => {
    if (!newPassword || newPassword.length < 6) {
      const msg = "Password must be at least 6 characters long.";
      showToast(msg, "error");
      return { error: msg };
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.auth.updateUser({
          password: newPassword
        });
        if (error) throw error;
        setIsRecoveryMode(false);
        showToast("Password updated successfully! You can now log in.", "info");
        return { success: true };
      } catch (err) {
        console.error("Update password error:", err);
        showToast(err.message || "Failed to update password", "error");
        return { error: err.message || "Failed to update password" };
      }
    } else {
      showToast("Supabase is not configured.", "error");
      return { error: "Supabase is not configured." };
    }
  };

  // ---------------- BANDS ACTIONS ----------------
  const addBand = async (newBand) => {
    const bandRecord = {
      id: `band-${Date.now()}`,
      ...newBand,
      status: "Approved",
      createdAt: new Date().toISOString().split('T')[0]
    };
    setBands(prev => [bandRecord, ...prev]);

    if (isSupabaseConfigured && supabase) {
      try {
        const { data: bandRow, error: bandErr } = await supabase
          .from('bands')
          .insert({
            id: bandRecord.id,
            name: newBand.name,
            genre: newBand.genre,
            leader_name: newBand.leader || user?.name || 'Leader',
            status: 'Approved'
          })
          .select()
          .single();

        if (bandErr) throw bandErr;

        if (bandRow && newBand.memberNames) {
          const membersToInsert = newBand.memberNames.map((name, i) => ({
            band_id: bandRow.id,
            member_name: name,
            register_number: newBand.registerNumbers?.[i] || '',
            secret_key: newBand.secretKeys?.[i] || newBand.memberKeys?.[i] || ''
          }));
          await supabase.from('band_members').insert(membersToInsert);
        }
      } catch (err) {
        console.error("Failed to sync band to Supabase:", err);
      }
    }

    showToast(`Band "${newBand.name}" registered successfully!`);
    return bandRecord;
  };

  const updateAdminBand = async (updatedBand) => {
    setBands(prev => prev.map(b => b.id === updatedBand.id ? updatedBand : b));

    if (isSupabaseConfigured && supabase) {
      try {
        const { error: bandErr } = await supabase
          .from('bands')
          .update({
            name: updatedBand.name,
            genre: updatedBand.genre,
            leader_name: updatedBand.madeBy || updatedBand.leader
          })
          .eq('id', updatedBand.id);

        if (bandErr) {
          console.error("Update band in Supabase error:", bandErr);
          showToast(`Failed to update band: ${bandErr.message}`, "error");
          fetchLiveBands();
          return;
        }

        if (updatedBand.members) {
          const { error: delErr } = await supabase
            .from('band_members')
            .delete()
            .eq('band_id', updatedBand.id);
          if (delErr) {
            console.error("Delete old band_members error:", delErr);
            showToast(`Failed to update band members: ${delErr.message}`, "error");
            fetchLiveBands();
            return;
          }

          const memberRows = updatedBand.members.map(m => ({
            band_id: updatedBand.id,
            member_name: m.name,
            register_number: m.reg,
            secret_key: m.key
          }));
          const { error: insErr } = await supabase.from('band_members').insert(memberRows);
          if (insErr) {
            console.error("Insert updated band_members error:", insErr);
            showToast(`Failed to save band members: ${insErr.message}`, "error");
            fetchLiveBands();
            return;
          }
        }
        notifyCrossTab('bands');
      } catch (err) {
        console.error("Update band in Supabase error:", err);
        showToast("Failed to sync band changes to server", "error");
        fetchLiveBands();
        return;
      }
    }

    showToast(`Updated band "${updatedBand.name}"`);
  };

  const deleteAdminBand = async (bandId) => {
    setBands(prev => prev.filter(b => b.id !== bandId));
    showToast(`Deleted band`, 'info');

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('bands').delete().eq('id', bandId);
      } catch (err) {
        console.error("Delete band in Supabase error:", err);
      }
    }
  };

  // ---------------- BOOKINGS ACTIONS ----------------
  const addBooking = async (newBooking) => {
    const isBlock = newBooking.bookingMode === 'Block';
    // Admin bookings are Approved (or Blocked). Non-admin member bookings start as Pending approval!
    const initialStatus = isBlock 
      ? 'Blocked' 
      : (isAdmin ? (newBooking.status || 'Approved') : 'Pending');

    const todayStr = getTodayIST();
    const isDirectlyApproved = initialStatus === 'Approved';
    const bookingRecord = {
      id: getNextLinearId(bookings, 'BKG', 4),
      ...newBooking,
      status: initialStatus,
      createdAt: todayStr,
      approvedAt: isDirectlyApproved ? todayStr : '',
      approvedBy: isDirectlyApproved ? (user?.name || 'Club Board') : '',
      approverRole: isDirectlyApproved ? (user?.role || 'Authorized Signatory') : ''
    };
    setBookings(prev => [bookingRecord, ...prev]);

    if (isSupabaseConfigured && supabase) {
      try {
        const insertPayload = {
          id: bookingRecord.id,
          slot_date: newBooking.date,
          time_slot: newBooking.timeSlot,
          booker_name: newBooking.bookerName || user?.name || 'Member',
          booker_reg: newBooking.bookerReg || user?.regNumber || '',
          band_name: newBooking.bandName || null,
          members_info: newBooking.membersInfo || [],
          status: initialStatus,
          block_reason: newBooking.blockReason || null
        };

        let { error } = await supabase
          .from('slot_bookings')
          .insert(insertPayload);

        // If a Declined/Rejected row still holds the (slot_date, time_slot) unique constraint, reuse it
        if (error && error.code === '23505') {
          const { data: existingRow } = await supabase
            .from('slot_bookings')
            .select('id, status')
            .eq('slot_date', newBooking.date)
            .eq('time_slot', newBooking.timeSlot)
            .maybeSingle();

          if (existingRow && (existingRow.status === 'Declined' || existingRow.status === 'Rejected')) {
            const reusePayload = {
              booker_name: insertPayload.booker_name,
              booker_reg: insertPayload.booker_reg,
              band_name: insertPayload.band_name,
              members_info: insertPayload.members_info,
              status: initialStatus,
              block_reason: insertPayload.block_reason,
              approved_at: isDirectlyApproved ? new Date().toISOString() : null,
              approved_by: isDirectlyApproved ? (user?.name || 'Club Board') : null,
              approver_role: isDirectlyApproved ? (user?.role || 'Authorized Signatory') : null,
              created_at: new Date().toISOString()
            };

            let reuseRes = await supabase
              .from('slot_bookings')
              .update(reusePayload)
              .eq('id', existingRow.id);

            // Fallback if optional approver columns don't exist in live schema
            if (reuseRes.error) {
              reuseRes = await supabase
                .from('slot_bookings')
                .update({
                  booker_name: insertPayload.booker_name,
                  booker_reg: insertPayload.booker_reg,
                  band_name: insertPayload.band_name,
                  members_info: insertPayload.members_info,
                  status: initialStatus,
                  block_reason: insertPayload.block_reason,
                  created_at: new Date().toISOString()
                })
                .eq('id', existingRow.id);
            }

            error = reuseRes.error;
            if (!error) {
              bookingRecord.id = existingRow.id;
              fetchLiveBookings();
            }
          }
        }

        if (error) {
          setBookings(prev => prev.filter(b => b.id !== bookingRecord.id));
          fetchLiveBookings();
          if (error.code === '23505') {
            showToast("This slot is already booked or blocked!", "error");
            return null;
          }
          console.error("Booking sync error:", error);
          showToast(`Failed to sync booking: ${error.message}`, "error");
          return null;
        }
      } catch (err) {
        setBookings(prev => prev.filter(b => b.id !== bookingRecord.id));
        fetchLiveBookings();
        console.error("Failed to sync booking to Supabase:", err);
        showToast("Failed to sync booking to server", "error");
        return null;
      }
    }

    if (isBlock) {
      showToast("Time slot blocked successfully.");
    } else if (initialStatus === 'Pending') {
      showToast("Booking submitted! Awaiting admin approval.", "info");
    } else {
      showToast("Practice slot booked successfully!");
    }

    notifyCrossTab('bookings');
    return bookingRecord;
  };

  const updateBookingStatus = async (id, newStatus) => {
    const todayStr = getTodayIST();
    const isNowApproved = newStatus === 'Approved';

    setBookings(prev =>
      prev.map(b => (b.id === id ? { 
        ...b, 
        status: newStatus,
        ...(isNowApproved ? { 
          approvedAt: todayStr,
          approvedBy: user?.name || b.approvedBy || 'Club Board',
          approverRole: user?.role || b.approverRole || 'Authorized Signatory'
        } : {})
      } : b))
    );

    if (isSupabaseConfigured && supabase) {
      try {
        const updatePayload = { status: newStatus };
        if (isNowApproved) {
          updatePayload.approved_at = new Date().toISOString();
          if (user?.name) updatePayload.approved_by = user.name;
          if (user?.role) updatePayload.approver_role = user.role;
        }
        let { error } = await supabase
          .from('slot_bookings')
          .update(updatePayload)
          .eq('id', id);

        // Fallback if approved_at / approved_by / approver_role columns don't exist in schema
        if (error && isNowApproved) {
          console.warn("[Supabase] Retrying booking approval with status only:", error.message);
          const retryRes = await supabase
            .from('slot_bookings')
            .update({ status: newStatus })
            .eq('id', id);
          error = retryRes.error;
        }

        // If the DB check constraint rejects 'Declined', fallback to 'Rejected'
        if (error && newStatus === 'Declined') {
          console.warn("[Supabase] Retrying booking decline with 'Rejected':", error.message);
          const fallbackRes = await supabase
            .from('slot_bookings')
            .update({ status: 'Rejected' })
            .eq('id', id);
          error = fallbackRes.error;
        }

        if (error) {
          console.error("[Supabase] Booking status update failed:", error.message);
          showToast(`Failed to update booking in database: ${error.message}`, "error");
          fetchLiveBookings();
          return;
        }
      } catch (err) {
        console.error("Booking status sync error:", err);
        showToast("Failed to sync booking status to database", "error");
        fetchLiveBookings();
        return;
      }
    }

    notifyCrossTab('bookings');
    showToast(`Booking marked as ${newStatus}`);
  };

  const deleteBooking = async (bookingId) => {
    setBookings(prev => prev.filter(b => b.id !== bookingId));

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.from('slot_bookings').delete().eq('id', bookingId);
        if (error) {
          console.error("Delete booking error:", error);
          showToast(`Failed to delete booking: ${error.message}`, "error");
          fetchLiveBookings();
          return;
        }
      } catch (err) {
        console.error("Delete booking error:", err);
        showToast("Failed to delete booking on server", "error");
        fetchLiveBookings();
        return;
      }
    }

    showToast("Booking deleted", "info");
    notifyCrossTab('bookings');
  };

  // ---------------- GEAR INVENTORY ACTIONS ----------------
  const addInstrument = async (item) => {
    const newInst = {
      id: item.id || getNextLinearId(instruments, 'INST', 4),
      name: item.name,
      category: item.category || 'Gear',
      code: item.code || getNextLinearId(instruments, 'GEAR', 3, 'code'),
      location: item.location || 'Music Room',
      condition: item.condition || 'Good',
      available: item.available !== false,
      image: item.image || ''
    };
    setInstruments(prev => [newInst, ...prev]);

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.from('instruments').insert({
          id: newInst.id,
          name: newInst.name,
          category: newInst.category,
          code: newInst.code,
          location: newInst.location,
          condition: newInst.condition,
          available: newInst.available,
          image: newInst.image
        });
        if (error) console.error("Error inserting gear into Supabase:", error);
      } catch (err) {
        console.error("Failed to add instrument to Supabase:", err);
      }
    }
    showToast(`Added ${newInst.name} to gear inventory!`);
    return newInst;
  };

  const updateInstrument = async (id, updates) => {
    setInstruments(prev =>
      prev.map(inst => (inst.id === id ? { ...inst, ...updates } : inst))
    );

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('instruments')
          .update(updates)
          .eq('id', id);
        if (error) console.error("Error updating gear in Supabase:", error);
      } catch (err) {
        console.error("Failed to update gear in Supabase:", err);
      }
    }
    showToast("Gear inventory updated.");
  };

  const deleteInstrument = async (id) => {
    setInstruments(prev => prev.filter(inst => inst.id !== id));

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('instruments')
          .delete()
          .eq('id', id);
        if (error) console.error("Error deleting gear from Supabase:", error);
      } catch (err) {
        console.error("Failed to delete gear from Supabase:", err);
      }
    }
    showToast("Equipment removed from inventory.", "info");
  };

  // ---------------- INSTRUMENT REQUISITION ACTIONS ----------------
  const addInstrumentRequest = async (newRequest) => {
    const instrumentsList = Array.isArray(newRequest.instruments) && newRequest.instruments.length > 0
      ? newRequest.instruments
      : (newRequest.instrumentName ? [{ name: newRequest.instrumentName, code: newRequest.instrumentCode || '' }] : []);

    const joinedNames = instrumentsList.map(i => i.name).join(', ');
    const joinedCodes = instrumentsList.map(i => i.code).filter(Boolean).join(', ');
    const reqName = (newRequest.requesterName || (user ? user.name : '') || 'Club Member').trim();

    const reqRecord = {
      id: getNextLinearId(instrumentRequests, 'REQ', 4),
      ...newRequest,
      instruments: instrumentsList,
      instrumentName: joinedNames,
      instrumentCode: joinedCodes,
      status: "Pending",
      requester: reqName,
      requesterName: reqName,
      requesterClub: (newRequest.requesterClub || '').trim(),
      contactNumber: (newRequest.contactNumber || '').trim(),
      regNumber: user ? user.regNumber : "",
      createdAt: getTodayIST()
    };
    setInstrumentRequests(prev => [reqRecord, ...prev]);

    if (isSupabaseConfigured && supabase) {
      const metaPayload = {
        requesterClub: reqRecord.requesterClub,
        contactNumber: reqRecord.contactNumber,
        borrowTime: newRequest.borrowTime || '17:00',
        returnTime: newRequest.returnTime || '10:00',
        instruments: instrumentsList
      };
      const packedEventName = `${(newRequest.purpose || '').trim()}\n[META]${JSON.stringify(metaPayload)}[/META]`;

      try {
        const { error } = await supabase
          .from('instrument_requests')
          .insert({
            id: reqRecord.id,
            instrument_name: joinedNames,
            instrument_code: joinedCodes,
            borrow_date: newRequest.borrowDate,
            return_date: newRequest.returnDate,
            event_name: packedEventName,
            booker_name: reqName,
            booker_reg: user ? user.regNumber : "",
            status: 'Pending'
          });
        if (error) console.error("Error creating instrument request in Supabase:", error);
      } catch (err) {
        console.error("Failed to sync instrument request:", err);
      }
    }

    showToast(`Requisition submitted for ${joinedNames}!`);
    return reqRecord;
  };

  const updateInstrumentStatus = async (id, newStatus) => {
    const todayStr = getTodayIST();
    setInstrumentRequests(prev =>
      prev.map(r => (r.id === id ? {
        ...r,
        status: newStatus,
        approvedAt: newStatus === 'Approved' ? todayStr : r.approvedAt,
        approvedBy: newStatus === 'Approved' ? (user?.name || 'Club Board') : r.approvedBy,
        approverRole: newStatus === 'Approved' ? (user?.role || 'Authorized Signatory') : r.approverRole
      } : r))
    );

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('instrument_requests')
          .update({ status: newStatus })
          .eq('id', id);
        if (error) console.error("Error updating instrument request in Supabase:", error);
      } catch (err) {
        console.error("Instrument status sync error:", err);
      }
    }

    showToast(`Instrument request marked as ${newStatus}`);
  };

  const deleteInstrumentRequest = async (id) => {
    setInstrumentRequests(prev => prev.filter(r => r.id !== id));

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('instrument_requests')
          .delete()
          .eq('id', id);
        if (error) console.error("Error deleting instrument request in Supabase:", error);
      } catch (err) {
        console.error("Delete instrument request error:", err);
      }
    }

    showToast("Instrument requisition deleted", "info");
  };

  // ---------------- USER & VERIFICATION ACTIONS ----------------
  const verifyMember = async (userIdOrReg) => {
    let targetName = '';
    let targetNextStatus = 'Verified';

    setAllUsers(prev => prev.map(u => {
      if (u.id === userIdOrReg || u.regNumber === userIdOrReg) {
        targetName = u.name;
        targetNextStatus = u.verified === 'Verified' ? 'Unverified' : 'Verified';
        return { ...u, verified: targetNextStatus };
      }
      return u;
    }));

    showToast(`${targetName || userIdOrReg} is now marked ${targetNextStatus}`);

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase
          .from('profiles')
          .update({ is_verified: targetNextStatus === 'Verified' })
          .or(`id.eq.${userIdOrReg},reg_number.eq.${userIdOrReg}`);
      } catch (err) {
        console.error("Verify member in Supabase error:", err);
      }
    }
  };

  const updateAdminUser = async (updatedUser) => {
    const nextInstruments = parseInstrumentsList(updatedUser.instruments ?? updatedUser.instrument);
    const nextInstrumentStr = nextInstruments.join(', ');
    const nextCoreTenures = parseTenuresList(updatedUser.coreTenures ?? updatedUser.coreTenure);
    const nextCoreTenureStr = nextCoreTenures.join(', ');
    const nextRole = normalizeClubRole(updatedUser.role);
    const normalizedUser = {
      ...updatedUser,
      role: nextRole,
      instruments: nextInstruments,
      instrument: nextInstrumentStr,
      coreTenures: nextCoreTenures,
      coreTenure: nextCoreTenureStr,
      areaOfInterest: (updatedUser.areaOfInterest || '').trim(),
      contactNumber: (updatedUser.contactNumber || '').trim()
    };

    setAllUsers(prev => prev.map(u => u.id === normalizedUser.id ? normalizedUser : u));

    // Also update current logged-in user immediately if it matches
    if (user && (user.id === normalizedUser.id || (user.email && normalizedUser.email && user.email.toLowerCase() === normalizedUser.email.toLowerCase()))) {
      setUser(prev => prev ? {
        ...prev,
        name: normalizedUser.name,
        email: normalizedUser.email,
        regNumber: normalizedUser.regNumber,
        role: nextRole,
        instruments: nextInstruments,
        instrument: nextInstrumentStr,
        coreTenures: nextCoreTenures,
        coreTenure: nextCoreTenureStr,
        areaOfInterest: normalizedUser.areaOfInterest,
        contactNumber: normalizedUser.contactNumber,
        secretKey: normalizedUser.secretKey || prev.secretKey,
        isAdmin: normalizedUser.type === 'Admin',
        verified: normalizedUser.verified === 'Verified'
      } : null);
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const basePayload = {
          name: normalizedUser.name,
          email: normalizedUser.email,
          reg_number: normalizedUser.regNumber,
          role: nextRole,
          instrument: packInstrumentWithMeta(nextInstruments, {
            areaOfInterest: normalizedUser.areaOfInterest,
            contactNumber: normalizedUser.contactNumber
          }),
          secret_key: normalizedUser.secretKey,
          is_admin: normalizedUser.type === 'Admin',
          is_verified: normalizedUser.verified === 'Verified'
        };

        let { error } = await supabase
          .from('profiles')
          .update({ ...basePayload, core_tenure: nextCoreTenureStr })
          .eq('id', normalizedUser.id);

        if (error && /core_tenure/i.test(error.message || '')) {
          const retry = await supabase
            .from('profiles')
            .update(basePayload)
            .eq('id', normalizedUser.id);
          error = retry.error;
        }
        if (error) {
          console.error("Update profile in Supabase error:", error);
          showToast(`Failed to sync profile update: ${error.message}`, "error");
          return;
        }
        notifyCrossTab('users');
      } catch (err) {
        console.error("Update profile in Supabase error:", err);
        showToast("Failed to sync profile update to server", "error");
        return;
      }
    }

    showToast(`Updated member account: ${normalizedUser.name}`);
  };

  const updateOwnProfile = async ({ instruments, areaOfInterest, contactNumber }) => {
    if (!user) return { error: 'Not signed in' };

    const nextInstruments = parseInstrumentsList(instruments);
    const nextInstrumentStr = nextInstruments.join(', ');
    const nextArea = (areaOfInterest || '').trim();
    const nextContact = (contactNumber || '').trim();

    setUser(prev => prev ? {
      ...prev,
      instruments: nextInstruments,
      instrument: nextInstrumentStr,
      areaOfInterest: nextArea,
      contactNumber: nextContact
    } : null);

    setAllUsers(prev => prev.map(u => (
      (u.id === user.id || (user.email && u.email?.toLowerCase() === user.email.toLowerCase()))
        ? {
            ...u,
            instruments: nextInstruments,
            instrument: nextInstrumentStr,
            areaOfInterest: nextArea,
            contactNumber: nextContact
          }
        : u
    )));

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('profiles')
          .update({
            instrument: packInstrumentWithMeta(nextInstruments, {
              areaOfInterest: nextArea,
              contactNumber: nextContact
            })
          })
          .eq('id', user.id);

        if (error) {
          console.error("Update own profile error:", error);
          showToast(`Failed to save profile changes: ${error.message}`, "error");
          return { error: error.message };
        }
        notifyCrossTab('users');
      } catch (err) {
        console.error("Update own profile exception:", err);
        showToast("Failed to sync profile changes to server", "error");
        return { error: err.message };
      }
    }

    showToast("Your musician profile has been updated!");
    return { success: true };
  };

  const deleteAdminUser = async (userId) => {
    setAllUsers(prev => prev.filter(u => u.id !== userId));
    showToast(`Deleted member account`, 'info');

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('profiles').delete().eq('id', userId);
      } catch (err) {
        console.error("Delete profile in Supabase error:", err);
      }
    }
  };

  const toggleAdmin = () => {
    // Admin mode is automatically determined by user role in database
  };

  const myBands = useMemo(() => {
    if (!user) return [];
    return bands.filter(b => isUserInBand(b, user));
  }, [bands, user]);

  const isUserBooking = useCallback((b, currentUser) => {
    if (!b || !currentUser) return false;
    const uReg = (currentUser.regNumber || '').trim().toLowerCase();
    const uName = (currentUser.name || '').trim().toLowerCase();

    // Direct booker match
    const matchesReg = uReg && b.bookerReg && b.bookerReg.trim().toLowerCase() === uReg;
    const matchesName = uName && b.bookerName && b.bookerName.trim().toLowerCase() === uName;
    if (matchesReg || matchesName) return true;

    // Member listed in membersInfo array
    if (Array.isArray(b.membersInfo) && b.membersInfo.some(m => {
      const mReg = (m.regNumber || m.regNo || '').trim().toLowerCase();
      const mName = (m.name || '').trim().toLowerCase();
      return (uReg && mReg === uReg) || (uName && mName === uName);
    })) {
      return true;
    }

    // Band match if booked under one of the user's bands
    if (b.bandName && bands.some(band => 
      band.name && 
      band.name.trim().toLowerCase() === b.bandName.trim().toLowerCase() && 
      isUserInBand(band, currentUser)
    )) {
      return true;
    }

    return false;
  }, [bands, isUserInBand]);

  const isUserInstrumentRequest = useCallback((req, currentUser) => {
    if (!req || !currentUser) return false;
    const uReg = (currentUser.regNumber || '').trim().toLowerCase();
    const uName = (currentUser.name || '').trim().toLowerCase();

    const reqReg = (req.regNumber || req.bookerReg || req.booker_reg || '').trim().toLowerCase();
    const reqName = (req.requester || req.bookerName || req.booker_name || '').trim().toLowerCase();

    const matchesReg = uReg && reqReg && reqReg === uReg;
    const matchesName = uName && reqName && reqName === uName;
    return Boolean(matchesReg || matchesName);
  }, []);

  const myBookings = useMemo(() => {
    if (!user) return [];
    return bookings.filter(b => isUserBooking(b, user));
  }, [bookings, user, isUserBooking]);

  const myInstrumentRequests = useMemo(() => {
    if (!user) return [];
    return instrumentRequests.filter(req => isUserInstrumentRequest(req, user));
  }, [instrumentRequests, user, isUserInstrumentRequest]);

  // ---------------- EVENT SUBMISSIONS ACTIONS ----------------
  const addSubmission = async (newSubmission) => {
    const todayStr = getTodayIST();
    const record = {
      id: getNextLinearId(submissions, 'SUB', 4),
      eventName: (newSubmission.eventName || '').trim(),
      bandId: newSubmission.bandId || '',
      bandName: (newSubmission.bandName || '').trim(),
      membersInfo: Array.isArray(newSubmission.membersInfo) ? newSubmission.membersInfo : [],
      repName: (newSubmission.repName || '').trim(),
      repContact: (newSubmission.repContact || '').trim(),
      repReg: (newSubmission.repReg || '').trim().toUpperCase(),
      driveLink: (newSubmission.driveLink || '').trim(),
      setlist: (newSubmission.setlist || '').trim(),
      submittedBy: user?.id || user?.regNumber || user?.email || '',
      createdAt: todayStr,
      createdAtTimestamp: new Date().toISOString()
    };

    setSubmissions(prev => [record, ...prev]);

    if (isSupabaseConfigured && supabase) {
      try {
        const basePayload = {
          id: record.id,
          event_name: record.eventName,
          band_id: record.bandId || null,
          band_name: record.bandName,
          members_info: record.membersInfo,
          rep_name: record.repName,
          rep_contact: record.repContact,
          rep_reg: record.repReg,
          drive_link: record.driveLink,
          submitted_by: record.submittedBy || null
        };

        let { error } = await supabase
          .from('submissions')
          .insert({ ...basePayload, setlist: record.setlist });

        if (error && error.code === '23505') {
          const { data: existingIds } = await supabase.from('submissions').select('id');
          const nextId = existingIds && existingIds.length > 0
            ? getNextLinearId(existingIds, 'SUB', 4)
            : `SUB-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
          const finalId = nextId === record.id
            ? `SUB-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`
            : nextId;

          const oldId = record.id;
          record.id = finalId;
          basePayload.id = finalId;
          setSubmissions(prev => prev.map(s => (s.id === oldId ? { ...s, id: finalId } : s)));

          const retryPk = await supabase
            .from('submissions')
            .insert({ ...basePayload, setlist: record.setlist });
          error = retryPk.error;
        }

        if (error && /setlist/i.test(error.message || '')) {
          const retry = await supabase
            .from('submissions')
            .insert(basePayload);
          error = retry.error;
        }

        if (error) {
          setSubmissions(prev => prev.filter(s => s.id !== record.id));
          console.error("Submission sync error:", error);
          showToast(`Failed to submit entry: ${error.message}`, "error");
          return null;
        }
        notifyCrossTab('submissions');
      } catch (err) {
        setSubmissions(prev => prev.filter(s => s.id !== record.id));
        console.error("Submission exception:", err);
        showToast("Failed to sync submission to server", "error");
        return null;
      }
    }

    showToast(`Submitted ${record.bandName} for ${record.eventName}!`);
    return record;
  };

  const deleteSubmission = async (id) => {
    setSubmissions(prev => prev.filter(s => s.id !== id));

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('submissions')
          .delete()
          .eq('id', id);
        if (error) {
          console.error("Delete submission error:", error);
          showToast(`Failed to delete submission: ${error.message}`, "error");
          fetchLiveSubmissions();
          return;
        }
        notifyCrossTab('submissions');
      } catch (err) {
        console.error("Delete submission exception:", err);
      }
    }

    showToast("Submission removed", "info");
  };

  const mySubmissions = useMemo(() => {
    if (!user) return [];
    const userReg = (user.regNumber || '').trim().toUpperCase();
    const userId = (user.id || '').trim();
    return submissions.filter(s =>
      (userId && s.submittedBy === userId) ||
      (userReg && (s.repReg || '').trim().toUpperCase() === userReg) ||
      myBands.some(b => (b.id && s.bandId && b.id === s.bandId) || (b.name && s.bandName && b.name.toLowerCase() === s.bandName.toLowerCase()))
    );
  }, [submissions, user, myBands]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        bands,
        myBands,
        isUserInBand,
        bookings,
        myBookings,
        isUserBooking,
        instruments,
        instrumentRequests,
        myInstrumentRequests,
        isUserInstrumentRequest,
        submissions,
        mySubmissions,
        addSubmission,
        deleteSubmission,
        allUsers,
        toast,
        setToast,
        loginAsDemo,
        loginWithCredentials,
        logout,
        addBand,
        updateAdminBand,
        deleteAdminBand,
        addBooking,
        updateBookingStatus,
        deleteBooking,
        addInstrument,
        updateInstrument,
        deleteInstrument,
        fetchLiveInstruments,
        addInstrumentRequest,
        updateInstrumentStatus,
        deleteInstrumentRequest,
        verifyMember,
        updateAdminUser,
        updateOwnProfile,
        deleteAdminUser,
        toggleAdmin,
        showToast,
        isRecoveryMode,
        setIsRecoveryMode,
        sendPasswordResetEmail,
        resendConfirmationEmail,
        updateUserPassword,
        refreshAllLiveData,
        refreshLiveBookings: fetchLiveBookings
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
