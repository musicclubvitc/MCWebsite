import React, { useState, useMemo } from 'react';
import { useAuth, isUserInBand } from '../../context/AuthContext';
import { useContent } from '../../context/ContentContext';
import { DEFAULT_MEMBER_INSTRUMENTS, DEFAULT_CORE_TENURE, parseInstrumentsList, parseTenuresList, normalizeClubRole } from '../../lib/profileUtils';
import { Users, Search, Phone, Sparkles, X } from 'lucide-react';

export const MemberDirectory = () => {
  const { user, isAdmin, allUsers, bands } = useAuth();
  const { content } = useContent();

  const [searchQuery, setSearchQuery] = useState('');
  const [instrumentFilter, setInstrumentFilter] = useState('All');
  const [tenureFilter, setTenureFilter] = useState('All');

  const instrumentOptions = useMemo(() => {
    const configured = content?.memberInstrumentOptions;
    return Array.isArray(configured) && configured.length > 0 ? configured : DEFAULT_MEMBER_INSTRUMENTS;
  }, [content?.memberInstrumentOptions]);

  const allAvailableTenures = useMemo(() => {
    const set = new Set();
    (allUsers || []).forEach(u => {
      parseTenuresList(u.coreTenures || u.coreTenure).forEach(t => set.add(t));
    });
    return Array.from(set).sort().reverse();
  }, [allUsers]);

  const activeUserTenures = useMemo(() => {
    const userTenures = parseTenuresList(user?.coreTenures || user?.coreTenure);
    if (userTenures.length > 0) return userTenures;
    const fallback = content?.currentCoreTenure || DEFAULT_CORE_TENURE;
    return parseTenuresList(fallback);
  }, [user?.coreTenures, user?.coreTenure, content?.currentCoreTenure]);

  const verifiedMembers = useMemo(() => {
    const allowedTenuresLower = activeUserTenures.map(t => t.toLowerCase());
    return (allUsers || [])
      .filter(u => u.verified === 'Verified' || u.type === 'Admin')
      .filter(u => {
        if (isAdmin) {
          if (tenureFilter === 'All') return true;
          const memberTenures = parseTenuresList(u.coreTenures || u.coreTenure);
          return memberTenures.some(t => t.toLowerCase() === tenureFilter.toLowerCase());
        }
        if (allowedTenuresLower.length === 0) return true;
        const memberTenures = parseTenuresList(u.coreTenures || u.coreTenure);
        return memberTenures.some(t => allowedTenuresLower.includes(t.toLowerCase()));
      });
  }, [allUsers, activeUserTenures, isAdmin, tenureFilter]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return verifiedMembers.filter(m => {
      const instList = m.instruments && m.instruments.length > 0 ? m.instruments : parseInstrumentsList(m.instrument);
      if (instrumentFilter !== 'All') {
        if (!instList.some(inst => inst.toLowerCase() === instrumentFilter.toLowerCase())) {
          return false;
        }
      }
      if (!q) return true;
      const nameMatch = (m.name || '').toLowerCase().includes(q);
      const instMatch = instList.some(i => i.toLowerCase().includes(q));
      const areaMatch = (m.areaOfInterest || '').toLowerCase().includes(q);
      const roleMatch = normalizeClubRole(m.role).toLowerCase().includes(q);
      return nameMatch || instMatch || areaMatch || roleMatch;
    });
  }, [verifiedMembers, searchQuery, instrumentFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 className="font-display font-bold text-2xl" style={{ color: '#F8FAFC' }}>
            Club Member Directory
          </h2>
          <p style={{ color: '#94A3B8', fontSize: '0.88rem', marginTop: '2px' }}>
            {isAdmin
              ? `Showing verified musicians across all tenures (${filteredMembers.length})`
              : `Showing verified musicians in ${activeUserTenures.length > 0 ? `Core Tenure: ${activeUserTenures.join(', ')}` : 'your tenure'} (${filteredMembers.length})`}
          </p>
        </div>
      </div>

      {/* Search & Instrument Filter */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px', display: 'flex', alignItems: 'center' }}>
          <Search className="w-4 h-4 text-slate-400" style={{ position: 'absolute', left: '12px' }} />
          <input
            type="text"
            placeholder="Search by name, instrument, or area of interest..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field"
            style={{ paddingLeft: '36px', fontSize: '0.86rem' }}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              style={{ position: 'absolute', right: '10px', background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={instrumentFilter}
          onChange={(e) => setInstrumentFilter(e.target.value)}
          className="input-field"
          style={{ width: 'auto', minWidth: '200px', fontSize: '0.86rem' }}
        >
          <option value="All">All Instruments</option>
          {instrumentOptions.map((inst) => (
            <option key={inst} value={inst}>{inst}</option>
          ))}
        </select>

        {isAdmin && (
          <select
            value={tenureFilter}
            onChange={(e) => setTenureFilter(e.target.value)}
            className="input-field"
            style={{ width: 'auto', minWidth: '170px', fontSize: '0.86rem' }}
          >
            <option value="All">All Tenures</option>
            {allAvailableTenures.map((ten) => (
              <option key={ten} value={ten}>{ten}</option>
            ))}
          </select>
        )}
      </div>

      {/* Directory Table */}
      <div className="glass-panel" style={{ padding: 0, overflow: 'hidden', borderRadius: '14px' }}>
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
          <table style={{ width: '100%', minWidth: '780px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ background: 'rgba(15, 23, 42, 0.95)', borderBottom: '1px solid var(--blue-border)', color: 'var(--blue-sky)', fontSize: '0.76rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '12px 16px' }}>Name</th>
                <th style={{ padding: '12px 16px' }}>Instruments</th>
                <th style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>Bands</th>
                <th style={{ padding: '12px 16px' }}>Area of Interest</th>
                <th style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>Contact Number</th>
              </tr>
            </thead>
            <tbody>
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '36px 20px', textAlign: 'center', color: '#64748B' }}>
                    <Users className="w-8 h-8" style={{ margin: '0 auto 8px auto', opacity: 0.5 }} />
                    No members match your search criteria.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member, idx) => {
                  const instList = member.instruments && member.instruments.length > 0
                    ? member.instruments
                    : parseInstrumentsList(member.instrument);
                  const bandCount = (bands || []).filter(b => isUserInBand(b, member)).length;
                  const roleLabel = normalizeClubRole(member.role);

                  return (
                    <tr
                      key={member.id || idx}
                      style={{
                        borderBottom: '1px solid var(--blue-border)',
                        background: idx % 2 === 0 ? 'rgba(15,23,42,0.5)' : 'transparent'
                      }}
                    >
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#F8FAFC' }}>{member.name}</div>
                        <span
                          className={member.type === 'Admin' ? 'badge-blue' : 'badge-sky'}
                          style={{ fontSize: '0.68rem', padding: '2px 7px', marginTop: '4px' }}
                        >
                          {roleLabel}
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px', maxWidth: '280px' }}>
                        {instList.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                            {instList.map((inst, iIdx) => (
                              <span
                                key={iIdx}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  fontSize: '0.74rem',
                                  fontWeight: 500,
                                  background: 'rgba(56, 189, 248, 0.1)',
                                  border: '1px solid rgba(56, 189, 248, 0.25)',
                                  color: '#BAE6FD'
                                }}
                              >
                                {inst}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: '#64748B', fontSize: '0.82rem' }}>Not specified</span>
                        )}
                      </td>

                      <td style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                        <span style={{
                          padding: '3px 10px',
                          borderRadius: '12px',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          background: bandCount > 0 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(255, 255, 255, 0.04)',
                          color: bandCount > 0 ? '#38bdf8' : '#94A3B8',
                          border: bandCount > 0 ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(255, 255, 255, 0.08)'
                        }}>
                          {bandCount} {bandCount === 1 ? 'Band' : 'Bands'}
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px', color: '#CBD5E1', maxWidth: '240px' }}>
                        {member.areaOfInterest ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--blue-sky)' }} />
                            <span>{member.areaOfInterest}</span>
                          </span>
                        ) : (
                          <span style={{ color: '#64748B', fontSize: '0.82rem' }}>—</span>
                        )}
                      </td>

                      <td style={{ padding: '14px 16px', whiteSpace: 'nowrap', fontFamily: 'monospace' }}>
                        {member.contactNumber ? (
                          <a
                            href={`tel:${member.contactNumber}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#38bdf8', textDecoration: 'none', fontWeight: 600 }}
                          >
                            <Phone className="w-3.5 h-3.5" />
                            {member.contactNumber}
                          </a>
                        ) : (
                          <span style={{ color: '#64748B', fontFamily: 'inherit', fontSize: '0.82rem' }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
