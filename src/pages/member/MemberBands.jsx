import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { 
  Disc, 
  Plus, 
  Users, 
  X, 
  CheckCircle2, 
  AlertCircle,
  Edit3,
  Trash2
} from 'lucide-react';

export const MemberBands = () => {
  const { myBands, addBand, updateAdminBand, user, isAdmin, allUsers } = useAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBand, setEditingBand] = useState(null);
  const [editMembers, setEditMembers] = useState([]);
  const [editError, setEditError] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Form State
  const [memberCount, setMemberCount] = useState(5);
  const [memberCountInput, setMemberCountInput] = useState('5');
  const [creatorMode, setCreatorMode] = useState('Self'); // 'Self' or 'Others'
  const [bandName, setBandName] = useState('');
  const [members, setMembers] = useState([
    { name: user?.name || '', reg: user?.regNumber || '', key: user?.secretKey || user?.id || '' },
    { name: '', reg: '', key: '' },
    { name: '', reg: '', key: '' },
    { name: '', reg: '', key: '' },
    { name: '', reg: '', key: '' }
  ]);
  const [formError, setFormError] = useState('');

  const commitMemberCount = (rawValue) => {
    const trimmed = String(rawValue ?? '').trim();
    const parsed = parseInt(trimmed, 10);
    const num = !trimmed || Number.isNaN(parsed) ? 3 : Math.max(3, Math.min(9, parsed));
    setMemberCount(num);
    setMemberCountInput(String(num));

    setMembers(prev => {
      const next = [...prev];
      while (next.length < num) {
        next.push({ name: '', reg: '', key: '' });
      }
      return next.slice(0, num);
    });
  };

  const handleCreatorModeChange = (mode) => {
    setCreatorMode(mode);
    setMembers(prev => {
      const updated = [...prev];
      if (mode === 'Self') {
        updated[0] = {
          name: user?.name || '',
          reg: user?.regNumber || '',
          key: user?.secretKey || user?.id || ''
        };
      } else {
        updated[0] = { name: '', reg: '', key: '' };
      }
      return updated;
    });
  };

  const handleMemberFieldChange = (index, field, value) => {
    setMembers(prev => {
      const updated = [...prev];
      updated[index][field] = value;
      return updated;
    });
  };

  // Resolve a secret key to a valid verified member account
  const findVerifiedMemberByKey = (rawKey) => {
    const key = (rawKey || '').trim();
    if (!key) return null;

    if (user && (user.secretKey === key || user.id === key)) {
      const isUserVerified = Boolean(user.verified === true || user.verified === 'Verified' || user.isAdmin);
      if (isUserVerified) {
        return {
          name: user.name,
          regNumber: user.regNumber,
          secretKey: user.secretKey || user.id
        };
      }
    }

    const matched = (allUsers || []).find(u => u.secretKey === key || u.id === key);
    if (!matched) return null;
    const isVerified = matched.verified === 'Verified' || matched.type === 'Admin';
    return isVerified ? matched : { ...matched, __unverified: true };
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError('');

    if (!bandName.trim()) {
      setFormError('Please enter a band name.');
      return;
    }

    if (members.length < 3 || members.length > 9) {
      setFormError('A band must have between 3 and 9 members.');
      return;
    }

    const hasEmpty = members.some(m => !m.name.trim() || !m.reg.trim() || !m.key.trim());
    if (hasEmpty) {
      setFormError('Please enter name, register number, and secret key for all members.');
      return;
    }

    // Validate every member's secret key maps to a valid verified member account
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      const matched = findVerifiedMemberByKey(m.key);
      if (!matched) {
        setFormError(`Member ${i + 1} (${m.name.trim()}): Secret key does not match any club member account.`);
        return;
      }
      if (matched.__unverified) {
        setFormError(`Member ${i + 1} (${matched.name}): This member account is not yet verified by an admin.`);
        return;
      }
      if (matched.regNumber && m.reg.trim().toUpperCase() !== matched.regNumber.trim().toUpperCase()) {
        setFormError(`Member ${i + 1}: Register number (${m.reg.trim()}) does not match the verified account for this secret key (${matched.regNumber}).`);
        return;
      }
    }

    const resolvedMembers = members.map(m => {
      const matched = findVerifiedMemberByKey(m.key);
      return {
        name: m.name.trim(),
        reg: m.reg.trim().toUpperCase(),
        key: matched?.secretKey || m.key.trim()
      };
    });

    addBand({
      name: bandName.trim(),
      genre: 'Official Lineup',
      leader: creatorMode === 'Self' ? (user ? user.name : resolvedMembers[0].name) : resolvedMembers[0].name,
      madeBy: user?.name || resolvedMembers[0]?.name || 'Club Member',
      memberCount: memberCount,
      members: resolvedMembers,
      memberNames: resolvedMembers.map(m => m.name),
      registerNumbers: resolvedMembers.map(m => m.reg),
      secretKeys: resolvedMembers.map(m => m.key)
    });

    setBandName('');
    setIsModalOpen(false);
  };

  const isBandCreator = (band) => {
    if (!band || !user) return false;
    if (isAdmin) return true;
    const creatorName = (band.madeBy || band.leader || '').trim().toLowerCase();
    const userName = (user.name || '').trim().toLowerCase();
    return Boolean(creatorName && userName && creatorName === userName);
  };

  const openEditBandModal = (band) => {
    const initialMembers = Array.isArray(band.members) && band.members.length > 0
      ? band.members.map(m => ({
          name: m.name || '',
          reg: m.reg || '',
          key: m.key || ''
        }))
      : (band.memberNames || []).map((name, idx) => ({
          name: name || '',
          reg: band.registerNumbers?.[idx] || '',
          key: band.secretKeys?.[idx] || ''
        }));
    setEditingBand(band);
    setEditMembers(initialMembers);
    setEditError('');
  };

  const handleSaveEditedMembers = async (e) => {
    e.preventDefault();
    if (!editingBand) return;
    setEditError('');

    if (editMembers.length < 3 || editMembers.length > 9) {
      setEditError('A band must have between 3 and 9 members.');
      return;
    }

    const hasEmpty = editMembers.some(m => !m.name.trim() || !m.reg.trim() || !m.key.trim());
    if (hasEmpty) {
      setEditError('Please enter name, register number, and secret key for all members.');
      return;
    }

    for (let i = 0; i < editMembers.length; i++) {
      const m = editMembers[i];
      const matched = findVerifiedMemberByKey(m.key);
      if (!matched) {
        setEditError(`Member ${i + 1} (${m.name.trim()}): Secret key does not match any club member account.`);
        return;
      }
      if (matched.__unverified) {
        setEditError(`Member ${i + 1} (${matched.name}): This member account is not yet verified by an admin.`);
        return;
      }
      if (matched.regNumber && m.reg.trim().toUpperCase() !== matched.regNumber.trim().toUpperCase()) {
        setEditError(`Member ${i + 1}: Register number (${m.reg.trim()}) does not match the verified account for this secret key (${matched.regNumber}).`);
        return;
      }
    }

    const resolvedMembers = editMembers.map(m => {
      const matched = findVerifiedMemberByKey(m.key);
      return {
        name: m.name.trim(),
        reg: m.reg.trim().toUpperCase(),
        key: matched?.secretKey || m.key.trim()
      };
    });

    setIsSavingEdit(true);
    await updateAdminBand({
      ...editingBand,
      memberCount: resolvedMembers.length,
      members: resolvedMembers,
      memberNames: resolvedMembers.map(m => m.name),
      registerNumbers: resolvedMembers.map(m => m.reg),
      secretKeys: resolvedMembers.map(m => m.key)
    });
    setIsSavingEdit(false);
    setEditingBand(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      
      {/* Top Banner & Action */}
      <div 
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <h2 className="font-display font-bold text-2xl" style={{ color: '#F8FAFC' }}>
            My Bands
          </h2>
          <p style={{ color: '#94A3B8', fontSize: '0.88rem' }}>
            Bands you have created or are a registered member of in VITC Music Club.
          </p>
        </div>

        <button
          onClick={() => {
            handleCreatorModeChange('Self');
            setIsModalOpen(true);
          }}
          className="btn-primary"
          style={{ fontSize: '0.88rem', padding: '9px 18px' }}
        >
          <Plus className="w-4 h-4" /> Form Band
        </button>
      </div>

      {/* Band Cards */}
      {myBands.length === 0 ? (
        <div className="glass-panel" style={{ padding: '50px 20px', textAlign: 'center' }}>
          <Disc className="w-10 h-10 text-slate-500" style={{ margin: '0 auto 12px auto' }} />
          <h3 style={{ color: '#F1F5F9', fontWeight: 600, fontSize: '1.1rem' }}>No bands registered yet</h3>
          <p style={{ color: '#94A3B8', fontSize: '0.85rem', marginTop: '4px' }}>You are not currently a member of any band. Form your band roster with fellow club musicians.</p>
          <button 
            onClick={() => setIsModalOpen(true)}
            className="btn-secondary"
            style={{ marginTop: '16px', fontSize: '0.82rem' }}
          >
            Form Your Band
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {myBands.map((band, idx) => (
            <div 
              key={band.id || idx}
              className="glass-panel"
              style={{
                padding: '24px',
                borderRadius: '16px',
                backgroundColor: 'rgba(15, 23, 42, 0.85)'
              }}
            >
              <div 
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: '12px',
                  marginBottom: '16px'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span className="badge-sky">Band {idx + 1}</span>
                    <span className="badge-success">{band.status || 'Active'}</span>
                  </div>

                  <h3 className="font-display font-bold text-xl" style={{ color: '#F8FAFC' }}>
                    {band.name}
                  </h3>
                  
                  <div style={{ fontSize: '0.82rem', color: '#94A3B8', marginTop: '4px' }}>
                    Made by: <strong style={{ color: '#CBD5E1' }}>{band.madeBy || band.leader}</strong> • Lineup: <strong style={{ color: 'var(--blue-sky)' }}>{band.memberCount || band.memberNames.length} Members</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {isBandCreator(band) && (
                    <button
                      type="button"
                      onClick={() => openEditBandModal(band)}
                      className="btn-ghost"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        fontSize: '0.78rem',
                        padding: '6px 12px',
                        borderColor: 'rgba(56, 189, 248, 0.35)',
                        color: 'var(--blue-sky)'
                      }}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Members
                    </button>
                  )}
                  <div className="badge-sky" style={{ fontSize: '0.78rem' }}>
                    Registered {band.createdAt || '2026-10-15'}
                  </div>
                </div>
              </div>

              {/* Members Table */}
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
                <table style={{ width: '100%', minWidth: '500px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--blue-border)', color: '#64748B', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                      <th style={{ padding: '8px 12px' }}>S.No.</th>
                      <th style={{ padding: '8px 12px' }}>Member Name</th>
                      <th style={{ padding: '8px 12px' }}>Registration Number</th>
                      <th style={{ padding: '8px 12px' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {band.memberNames.map((name, mIdx) => (
                      <tr 
                        key={mIdx}
                        style={{
                          borderBottom: '1px solid rgba(255, 255, 255, 0.02)',
                          color: '#CBD5E1'
                        }}
                      >
                        <td style={{ padding: '10px 12px', color: '#64748B' }}>{mIdx + 1}</td>
                        <td style={{ padding: '10px 12px', fontWeight: 600, color: '#F8FAFC' }}>
                          {name}
                        </td>
                        <td style={{ padding: '10px 12px', color: 'var(--blue-sky)', fontFamily: 'monospace' }}>
                          {band.registerNumbers ? band.registerNumbers[mIdx] : '24BCE1000'}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span style={{ color: '#34D399', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

            </div>
          ))}
        </div>
      )}

      {/* Modal: Form Band (Matching Screenshot 3) */}
      {isModalOpen && (
        <div 
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100000,
            backgroundColor: 'rgba(8, 12, 22, 0.88)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={() => setIsModalOpen(false)}
        >
          <div 
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: '720px',
              backgroundColor: 'rgba(15, 23, 42, 0.98)',
              border: '1.5px solid var(--blue-sky)',
              borderRadius: '16px',
              padding: '28px',
              maxHeight: '90vh',
              overflowY: 'auto',
              position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setIsModalOpen(false)}
              style={{
                position: 'absolute',
                top: '18px',
                right: '18px',
                background: 'rgba(255, 255, 255, 0.05)',
                border: 'none',
                color: '#94A3B8',
                borderRadius: '50%',
                width: '30px',
                height: '30px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X className="w-4 h-4" />
            </button>

            <div style={{ textAlign: 'center', marginBottom: '24px' }}>
              <h2 className="font-display font-bold text-2xl" style={{ color: '#F8FAFC' }}>
                FORM YOUR BAND
              </h2>
            </div>

            {formError && (
              <div 
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#f87171',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  marginBottom: '16px',
                  fontSize: '0.85rem'
                }}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Member Count */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '6px' }}>
                  How many members you want to add in band? (3–9)
                </label>
                <input
                  type="number"
                  min="3"
                  max="9"
                  value={memberCountInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^\d+$/.test(val)) {
                      setMemberCountInput(val);
                    }
                  }}
                  onBlur={() => commitMemberCount(memberCountInput)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitMemberCount(memberCountInput);
                    }
                  }}
                  className="input-field"
                />
              </div>

              {/* Creator Mode: Self vs Others */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <label 
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: creatorMode === 'Self' ? '1px solid var(--blue-sky)' : '1px solid var(--blue-border)',
                    background: creatorMode === 'Self' ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                    cursor: 'pointer',
                    color: creatorMode === 'Self' ? 'var(--blue-sky)' : '#94A3B8',
                    fontWeight: 600,
                    fontSize: '0.9rem'
                  }}
                >
                  <input
                    type="radio"
                    name="creatorMode"
                    value="Self"
                    checked={creatorMode === 'Self'}
                    onChange={() => handleCreatorModeChange('Self')}
                    style={{ accentColor: 'var(--blue-sky)' }}
                  />
                  Self
                </label>

                <label 
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: creatorMode === 'Others' ? '1px solid var(--blue-sky)' : '1px solid var(--blue-border)',
                    background: creatorMode === 'Others' ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                    cursor: 'pointer',
                    color: creatorMode === 'Others' ? 'var(--blue-sky)' : '#94A3B8',
                    fontWeight: 600,
                    fontSize: '0.9rem'
                  }}
                >
                  <input
                    type="radio"
                    name="creatorMode"
                    value="Others"
                    checked={creatorMode === 'Others'}
                    onChange={() => handleCreatorModeChange('Others')}
                    style={{ accentColor: 'var(--blue-sky)' }}
                  />
                  Others
                </label>
              </div>

              {/* Band Name */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '6px' }}>
                  Band Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter Band Name"
                  value={bandName}
                  onChange={(e) => setBandName(e.target.value)}
                  className="input-field"
                />
              </div>

              {/* Dynamic Member Rows */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '6px' }}>
                {members.map((m, idx) => (
                  <div 
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                      gap: '10px',
                      padding: '12px',
                      background: 'rgba(255, 255, 255, 0.02)',
                      borderRadius: '8px',
                      border: '1px solid var(--blue-border)'
                    }}
                  >
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: '#94A3B8', marginBottom: '4px' }}>
                        Member {idx + 1} name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={`Enter Member ${idx + 1} name`}
                        value={m.name}
                        onChange={(e) => handleMemberFieldChange(idx, 'name', e.target.value)}
                        className="input-field"
                        style={{ paddingBlock: '6px', fontSize: '0.85rem' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: '#94A3B8', marginBottom: '4px' }}>
                        Register number {idx + 1}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={`Register number ${idx + 1}`}
                        value={m.reg}
                        onChange={(e) => handleMemberFieldChange(idx, 'reg', e.target.value)}
                        className="input-field"
                        style={{ paddingBlock: '6px', fontSize: '0.85rem' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: '#94A3B8', marginBottom: '4px' }}>
                        Member {idx + 1} key *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={`Member ${idx + 1} secret key`}
                        value={m.key}
                        onChange={(e) => handleMemberFieldChange(idx, 'key', e.target.value)}
                        className="input-field"
                        style={{ paddingBlock: '6px', fontSize: '0.85rem', fontFamily: 'monospace' }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="btn-primary"
                style={{ width: '100%', padding: '12px', marginTop: '10px', fontSize: '0.95rem' }}
              >
                Form Now
              </button>

            </form>
          </div>
        </div>
      )}

      {/* EDIT BAND MEMBERS MODAL (for Band Creator) */}
      {editingBand && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(9, 14, 25, 0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: '680px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '32px',
              backgroundColor: '#0F172A',
              position: 'relative',
              borderRadius: '16px'
            }}
          >
            <button
              type="button"
              onClick={() => setEditingBand(null)}
              style={{
                position: 'absolute',
                top: '20px',
                right: '20px',
                background: 'none',
                border: 'none',
                color: '#94A3B8',
                cursor: 'pointer'
              }}
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="font-display font-bold text-2xl" style={{ color: '#F8FAFC', marginBottom: '4px' }}>
              EDIT BAND MEMBERS
            </h3>
            <p style={{ color: '#94A3B8', fontSize: '0.85rem', marginBottom: '20px' }}>
              Updating lineup for <strong style={{ color: 'var(--blue-sky)' }}>{editingBand.name}</strong> (3–9 verified members)
            </p>

            {editError && (
              <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#fca5a5', padding: '10px 14px', borderRadius: '8px', fontSize: '0.84rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEditedMembers} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '0.84rem', color: '#CBD5E1', fontWeight: 600 }}>
                  Members ({editMembers.length}/9)
                </span>
                {editMembers.length < 9 && (
                  <button
                    type="button"
                    onClick={() => setEditMembers(prev => [...prev, { name: '', reg: '', key: '' }])}
                    className="btn-ghost"
                    style={{ fontSize: '0.78rem', padding: '5px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Member
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {editMembers.map((m, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',
                      gap: '10px',
                      padding: '12px',
                      background: 'rgba(255, 255, 255, 0.02)',
                      borderRadius: '8px',
                      border: '1px solid var(--blue-border)',
                      alignItems: 'end'
                    }}
                  >
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: '#94A3B8', marginBottom: '4px' }}>
                        Member {idx + 1} name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={`Member ${idx + 1} name`}
                        value={m.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditMembers(prev => prev.map((item, i) => i === idx ? { ...item, name: val } : item));
                        }}
                        className="input-field"
                        style={{ paddingBlock: '6px', fontSize: '0.85rem' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: '#94A3B8', marginBottom: '4px' }}>
                        Register number {idx + 1}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={`Register number ${idx + 1}`}
                        value={m.reg}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditMembers(prev => prev.map((item, i) => i === idx ? { ...item, reg: val } : item));
                        }}
                        className="input-field"
                        style={{ paddingBlock: '6px', fontSize: '0.85rem' }}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'end' }}>
                      <div style={{ flex: 1 }}>
                        <label style={{ display: 'block', fontSize: '0.72rem', color: '#94A3B8', marginBottom: '4px' }}>
                          Member {idx + 1} key *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder={`Secret key`}
                          value={m.key}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditMembers(prev => prev.map((item, i) => i === idx ? { ...item, key: val } : item));
                          }}
                          className="input-field"
                          style={{ paddingBlock: '6px', fontSize: '0.85rem', fontFamily: 'monospace' }}
                        />
                      </div>
                      {editMembers.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setEditMembers(prev => prev.filter((_, i) => i !== idx))}
                          style={{
                            background: 'rgba(239, 68, 68, 0.1)',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            color: '#f87171',
                            borderRadius: '8px',
                            padding: '7px 8px',
                            cursor: 'pointer'
                          }}
                          title="Remove member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => setEditingBand(null)}
                  className="btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="btn-primary"
                  style={{ padding: '10px 24px', fontSize: '0.9rem' }}
                >
                  {isSavingEdit ? 'Saving...' : 'Save Band Members'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
