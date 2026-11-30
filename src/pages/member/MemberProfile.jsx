import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useContent } from '../../context/ContentContext';
import { DEFAULT_MEMBER_INSTRUMENTS, parseInstrumentsList, normalizeClubRole } from '../../lib/profileUtils';
import { 
  Disc, 
  Clock, 
  Guitar, 
  Copy, 
  Key,
  Edit3,
  Check,
  X,
  Save
} from 'lucide-react';

export const MemberProfile = ({ setActiveMemberSubTab }) => {
  const { user, myBands, myBookings, myInstrumentRequests, updateOwnProfile, showToast } = useAuth();
  const { content } = useContent();

  const instrumentOptions = useMemo(() => {
    const configured = content?.memberInstrumentOptions;
    return Array.isArray(configured) && configured.length > 0 ? configured : DEFAULT_MEMBER_INSTRUMENTS;
  }, [content?.memberInstrumentOptions]);

  const userInstruments = useMemo(() => {
    if (!user) return [];
    return user.instruments && user.instruments.length > 0
      ? user.instruments
      : parseInstrumentsList(user.instrument);
  }, [user]);

  const [isEditing, setIsEditing] = useState(false);
  const [editInstruments, setEditInstruments] = useState(userInstruments);
  const [editAreaOfInterest, setEditAreaOfInterest] = useState(user?.areaOfInterest || '');
  const [editContactNumber, setEditContactNumber] = useState(user?.contactNumber || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isEditing && user) {
      setEditInstruments(userInstruments);
      setEditAreaOfInterest(user.areaOfInterest || '');
      setEditContactNumber(user.contactNumber || '');
    }
  }, [user, userInstruments, isEditing]);

  if (!user) return null;

  const copyField = (val, label) => {
    navigator.clipboard.writeText(val);
    showToast(`${label} copied to clipboard!`);
  };

  const toggleInstrument = (inst) => {
    setEditInstruments(prev =>
      prev.includes(inst) ? prev.filter(item => item !== inst) : [...prev, inst]
    );
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateOwnProfile({
      instruments: editInstruments,
      areaOfInterest: editAreaOfInterest,
      contactNumber: editContactNumber
    });
    setSaving(false);
    if (res?.success) {
      setIsEditing(false);
    }
  };

  const roleDisplay = normalizeClubRole(user.role);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      
      {/* Profile Card */}
      <div 
        className="glass-panel"
        style={{
          padding: 'clamp(24px, 4vw, 36px)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '32px',
          alignItems: 'start',
          backgroundColor: 'rgba(15, 23, 42, 0.9)'
        }}
      >
        {/* Left: Identity info (No profile photo) */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
          <h2 className="font-display font-bold text-2xl md:text-3xl" style={{ color: '#F8FAFC', margin: 0 }}>
            {user.name}
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="badge-sky">{roleDisplay}</span>
            <span className="badge-success">Verified</span>
          </div>

          <p style={{ color: '#94A3B8', fontSize: '0.88rem', margin: '4px 0 0 0', lineHeight: '1.5' }}>
            Registered member of the VIT Chennai Music Club community.
          </p>

          {!isEditing && (
            <button
              onClick={() => setIsEditing(true)}
              className="btn-secondary"
              style={{ marginTop: '8px', fontSize: '0.82rem', padding: '7px 16px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit Instruments, Interest &amp; Contact
            </button>
          )}
        </div>

        {/* Right: Credentials */}
        <div>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#F1F5F9', marginBottom: '14px' }}>
            Musician Identity &amp; Credentials
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--blue-border)' }}>
              <span style={{ color: '#94A3B8', fontSize: '0.85rem' }}>Full Name</span>
              <strong style={{ color: '#F1F5F9', fontSize: '0.9rem' }}>{user.name}</strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--blue-border)' }}>
              <span style={{ color: '#94A3B8', fontSize: '0.85rem' }}>Registration Number</span>
              <strong style={{ color: 'var(--blue-sky)', fontSize: '0.9rem' }}>{user.regNumber}</strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--blue-border)' }}>
              <span style={{ color: '#94A3B8', fontSize: '0.85rem' }}>Student Email</span>
              <span style={{ color: '#F1F5F9', fontSize: '0.85rem' }}>{user.email}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--blue-border)' }}>
              <span style={{ color: '#94A3B8', fontSize: '0.85rem' }}>Role in Club</span>
              <span style={{ color: '#CBD5E1', fontSize: '0.85rem' }}>{roleDisplay}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--blue-border)' }}>
              <span style={{ color: '#94A3B8', fontSize: '0.85rem', flexShrink: 0 }}>Instruments Played</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', justifyContent: 'flex-end' }}>
                {userInstruments.length > 0 ? (
                  userInstruments.map((inst, i) => (
                    <span key={i} className="badge-sky" style={{ fontSize: '0.72rem', padding: '2px 8px' }}>
                      {inst}
                    </span>
                  ))
                ) : (
                  <span style={{ color: '#64748B', fontSize: '0.84rem' }}>Not specified</span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--blue-border)' }}>
              <span style={{ color: '#94A3B8', fontSize: '0.85rem', flexShrink: 0 }}>Area of Interest</span>
              <span style={{ color: user.areaOfInterest ? '#F1F5F9' : '#64748B', fontSize: '0.85rem', textAlign: 'right' }}>
                {user.areaOfInterest || 'Not specified'}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--blue-border)' }}>
              <span style={{ color: '#94A3B8', fontSize: '0.85rem', flexShrink: 0 }}>Contact Number</span>
              <span style={{ color: user.contactNumber ? 'var(--blue-sky)' : '#64748B', fontSize: '0.85rem', fontFamily: user.contactNumber ? 'monospace' : 'inherit' }}>
                {user.contactNumber || 'Not specified'}
              </span>
            </div>

            {/* Secret Key with show/hide */}
            <SecretKeyRow secretKey={user.secretKey || user.id} onCopy={copyField} />

          </div>
        </div>
      </div>

      {/* Inline Profile Editor */}
      {isEditing && (
        <form
          onSubmit={handleSaveProfile}
          className="glass-panel"
          style={{
            padding: '24px 28px',
            backgroundColor: 'rgba(15, 23, 42, 0.96)',
            border: '1.5px solid var(--blue-sky)',
            borderRadius: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="font-display font-bold text-lg" style={{ color: '#F8FAFC', margin: 0 }}>
              Update Musician Profile
            </h3>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="btn-ghost"
              style={{ padding: '6px', borderRadius: '8px' }}
              title="Cancel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
                Contact Number
              </label>
              <input
                type="tel"
                placeholder="Enter your phone number"
                value={editContactNumber}
                onChange={(e) => setEditContactNumber(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
                Area of Interest
              </label>
              <input
                type="text"
                placeholder="e.g. Rock, Carnatic Fusion, Mixing, Songwriting"
                value={editAreaOfInterest}
                onChange={(e) => setEditAreaOfInterest(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1' }}>
                Instruments You Play (Multiple Selection)
              </label>
              <span className="badge-sky" style={{ fontSize: '0.72rem' }}>
                {editInstruments.length} selected
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {Array.from(new Set([...instrumentOptions, ...editInstruments])).map((inst) => {
                const isSelected = editInstruments.includes(inst);
                return (
                  <button
                    key={inst}
                    type="button"
                    onClick={() => toggleInstrument(inst)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      borderRadius: '20px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: isSelected ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255, 255, 255, 0.04)',
                      border: isSelected ? '1px solid var(--blue-sky)' : '1px solid rgba(255, 255, 255, 0.1)',
                      color: isSelected ? '#38bdf8' : '#CBD5E1',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                    {inst}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Activity Stats */}
      <div 
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px'
        }}
      >
        <div 
          onClick={() => setActiveMemberSubTab('bands')}
          className="glass-panel glass-panel-hover"
          style={{ padding: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '14px' }}
        >
          <div style={{ background: 'rgba(56, 189, 248, 0.1)', padding: '12px', borderRadius: '10px', color: 'var(--blue-sky)' }}>
            <Disc className="w-6 h-6" />
          </div>
          <div>
            <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#F8FAFC' }}>{myBands ? myBands.length : 0}</div>
            <div style={{ fontSize: '0.8rem', color: '#94A3B8' }}>My Bands</div>
          </div>
        </div>

        <div 
          onClick={() => setActiveMemberSubTab('bookings')}
          className="glass-panel glass-panel-hover"
          style={{ padding: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '14px' }}
        >
          <div style={{ background: 'rgba(37, 99, 235, 0.15)', padding: '12px', borderRadius: '10px', color: '#60a5fa' }}>
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#F8FAFC' }}>{myBookings ? myBookings.length : 0}</div>
            <div style={{ fontSize: '0.8rem', color: '#94A3B8' }}>Slot Bookings</div>
          </div>
        </div>

        <div 
          onClick={() => setActiveMemberSubTab('instruments')}
          className="glass-panel glass-panel-hover"
          style={{ padding: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '14px' }}
        >
          <div style={{ background: 'rgba(56, 189, 248, 0.1)', padding: '12px', borderRadius: '10px', color: 'var(--blue-sky)' }}>
            <Guitar className="w-6 h-6" />
          </div>
          <div>
            <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#F8FAFC' }}>{myInstrumentRequests ? myInstrumentRequests.length : 0}</div>
            <div style={{ fontSize: '0.8rem', color: '#94A3B8' }}>Equipment Requests</div>
          </div>
        </div>
      </div>

    </div>
  );
};

// Secret Key row with show/hide toggle
const SecretKeyRow = ({ secretKey, onCopy }) => {
  const [visible, setVisible] = React.useState(false);
  const masked = '•'.repeat(Math.min(secretKey.length, 24));

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '8px', border: '1px solid var(--blue-border)', gap: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#94A3B8', fontSize: '0.85rem', flexShrink: 0 }}>
        <Key style={{ width: '14px', height: '14px' }} />
        Your Key
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
        <span style={{ color: visible ? 'var(--blue-sky)' : '#64748B', fontSize: '0.82rem', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {visible ? secretKey : masked}
        </span>
        <button
          onClick={() => setVisible(v => !v)}
          style={{ background: 'rgba(56,189,248,0.08)', border: '1px solid var(--blue-border)', color: 'var(--blue-sky)', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          {visible ? 'HIDE' : 'SHOW'}
        </button>
        {visible && (
          <button
            onClick={() => onCopy(secretKey, 'Secret Key')}
            style={{ background: 'transparent', border: 'none', color: '#64748B', cursor: 'pointer', padding: '2px', flexShrink: 0 }}
          >
            <Copy style={{ width: '13px', height: '13px' }} />
          </button>
        )}
      </div>
    </div>
  );
};
