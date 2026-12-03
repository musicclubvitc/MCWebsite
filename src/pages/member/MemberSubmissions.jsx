import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useContent } from '../../context/ContentContext';
import { Send, Plus, ExternalLink, Calendar, Disc, Users, User, Phone, Hash, AlertCircle, X } from 'lucide-react';

export const MemberSubmissions = () => {
  const { user, myBands, mySubmissions, addSubmission } = useAuth();
  const { content } = useContent();

  const defaultEventName = content?.currentSubmissionEventName || '';

  const [showForm, setShowForm] = useState(false);
  const [eventName, setEventName] = useState(defaultEventName);
  const [repName, setRepName] = useState(user?.name || '');
  const [repContact, setRepContact] = useState(user?.contactNumber || '');
  const [repReg, setRepReg] = useState(user?.regNumber || '');
  const [selectedBandId, setSelectedBandId] = useState('');
  const [driveLink, setDriveLink] = useState('');
  const [setlist, setSetlist] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!showForm) {
      setEventName(defaultEventName);
      setRepName(user?.name || '');
      setRepContact(user?.contactNumber || '');
      setRepReg(user?.regNumber || '');
      if (myBands.length > 0 && !selectedBandId) {
        setSelectedBandId(myBands[0].id || myBands[0].name || '');
      }
    }
  }, [showForm, defaultEventName, user, myBands, selectedBandId]);

  const handleOpenNew = () => {
    setFormError('');
    setEventName(defaultEventName);
    setRepName(user?.name || '');
    setRepContact(user?.contactNumber || '');
    setRepReg(user?.regNumber || '');
    setSelectedBandId(myBands[0]?.id || myBands[0]?.name || '');
    setDriveLink('');
    setSetlist('');
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!eventName.trim()) {
      setFormError('Please enter the event name.');
      return;
    }
    if (!repName.trim() || !repContact.trim() || !repReg.trim()) {
      setFormError('Please enter representative name, contact number, and registration number.');
      return;
    }
    const chosenBand = myBands.find(
      (b) => (b.id && b.id === selectedBandId) || b.name === selectedBandId
    );
    if (!chosenBand) {
      setFormError('Please select one of your registered bands.');
      return;
    }
    const cleanLink = driveLink.trim();
    if (!cleanLink || !/^https?:\/\/.+/i.test(cleanLink)) {
      setFormError('Please enter a valid Google Drive URL starting with http:// or https://.');
      return;
    }

    const membersInfo = Array.isArray(chosenBand.members) && chosenBand.members.length > 0
      ? chosenBand.members.map((m) => ({
          name: m.name || '',
          reg: m.reg || '',
          key: m.key || ''
        }))
      : (chosenBand.memberNames || []).map((name, idx) => ({
          name,
          reg: chosenBand.registerNumbers?.[idx] || ''
        }));

    setIsSubmitting(true);
    const created = await addSubmission({
      eventName: eventName.trim(),
      bandId: chosenBand.id || '',
      bandName: chosenBand.name,
      membersInfo,
      repName: repName.trim(),
      repContact: repContact.trim(),
      repReg: repReg.trim().toUpperCase(),
      driveLink: cleanLink,
      setlist: setlist.trim()
    });
    setIsSubmitting(false);

    if (created) {
      setShowForm(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 className="font-display font-bold text-2xl" style={{ color: '#F8FAFC' }}>
            Event Submissions
          </h2>
          <p style={{ color: '#94A3B8', fontSize: '0.88rem', marginTop: '2px' }}>
            Submit your band&apos;s Google Drive audition/entry link and view your submission history
            {defaultEventName ? ` • Current Event: ${defaultEventName}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : handleOpenNew())}
          className="btn-primary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem' }}
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? 'Cancel' : 'New Submission'}
        </button>
      </div>

      {/* New Submission Form */}
      {showForm && (
        <div
          className="glass-panel"
          style={{
            padding: '24px',
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            border: '1px solid rgba(56, 189, 248, 0.35)'
          }}
        >
          <h3 className="font-display font-bold text-lg" style={{ color: '#F8FAFC', marginBottom: '16px' }}>
            Make a New Submission
          </h3>

          {formError && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              color: '#fca5a5',
              padding: '10px 14px',
              borderRadius: '8px',
              fontSize: '0.84rem',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{formError}</span>
            </div>
          )}

          {myBands.length === 0 ? (
            <div style={{ color: '#FBBF24', fontSize: '0.9rem' }}>
              You are not part of any registered band yet. Please form or join a band in <strong>My Bands</strong> before submitting.
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
                    Event Name
                  </label>
                  <input
                    type="text"
                    required
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="e.g. Vibrance Auditions 2026"
                    className="input-field"
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
                    Select Band
                  </label>
                  <select
                    required
                    value={selectedBandId}
                    onChange={(e) => setSelectedBandId(e.target.value)}
                    className="input-field"
                  >
                    {myBands.map((b) => (
                      <option key={b.id || b.name} value={b.id || b.name}>
                        {b.name} ({(b.members?.length || b.memberNames?.length || b.memberCount || 0)} members)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
                    Representative Name
                  </label>
                  <input
                    type="text"
                    required
                    value={repName}
                    onChange={(e) => setRepName(e.target.value)}
                    placeholder="Representative full name"
                    className="input-field"
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
                    Representative Contact Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={repContact}
                    onChange={(e) => setRepContact(e.target.value)}
                    placeholder="e.g. +91 98765 43210"
                    className="input-field"
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
                    Representative Registration Number
                  </label>
                  <input
                    type="text"
                    required
                    value={repReg}
                    onChange={(e) => setRepReg(e.target.value.toUpperCase())}
                    placeholder="e.g. 24BCE5259"
                    className="input-field"
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
                    Google Drive Link
                  </label>
                  <input
                    type="url"
                    required
                    value={driveLink}
                    onChange={(e) => setDriveLink(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
                  Setlist
                </label>
                <textarea
                  rows={3}
                  value={setlist}
                  onChange={(e) => setSetlist(e.target.value)}
                  placeholder={'e.g.\n1. Song One\n2. Song Two'}
                  className="input-field"
                  style={{ resize: 'vertical', minHeight: '76px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <Send className="w-4 h-4" />
                  {isSubmitting ? 'Submitting...' : 'Submit Entry'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Submission History */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h3 className="font-display font-bold text-lg" style={{ color: '#E2E8F0' }}>
          Submission History ({mySubmissions.length})
        </h3>

        {mySubmissions.length === 0 ? (
          <div className="glass-panel" style={{ padding: '40px 24px', textAlign: 'center', color: '#94A3B8' }}>
            <Send className="w-8 h-8 mx-auto mb-3 text-slate-500" />
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#CBD5E1', marginBottom: '4px' }}>
              No submissions yet
            </div>
            <div style={{ fontSize: '0.84rem' }}>
              Click &ldquo;New Submission&rdquo; above to submit a band entry for an event.
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: '14px' }}>
            {mySubmissions.map((sub) => (
              <div
                key={sub.id}
                className="glass-panel"
                style={{
                  padding: '18px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  backgroundColor: 'rgba(15, 23, 42, 0.72)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--blue-sky)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      {sub.eventName}
                    </div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#F8FAFC', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                      <Disc className="w-4 h-4 text-sky-400 shrink-0" />
                      {sub.bandName}
                    </div>
                  </div>
                  <span style={{ fontSize: '0.75rem', color: '#94A3B8', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                    <Calendar className="w-3.5 h-3.5" />
                    {sub.createdAt || '—'}
                  </span>
                </div>

                <div style={{ fontSize: '0.82rem', color: '#CBD5E1', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    {sub.repName}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#94A3B8' }}>
                    <Hash className="w-3.5 h-3.5 text-slate-400" />
                    {sub.repReg}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#94A3B8' }}>
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {sub.repContact}
                  </span>
                </div>

                {Array.isArray(sub.membersInfo) && sub.membersInfo.length > 0 && (
                  <div style={{ fontSize: '0.78rem', color: '#94A3B8', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{sub.membersInfo.length} band members included</span>
                  </div>
                )}

                {sub.setlist && (
                  <div style={{ fontSize: '0.8rem', color: '#CBD5E1', background: 'rgba(2, 6, 23, 0.45)', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(56, 189, 248, 0.15)', whiteSpace: 'pre-line' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--blue-sky)', textTransform: 'uppercase', display: 'block', marginBottom: '2px' }}>
                      Setlist
                    </span>
                    {sub.setlist}
                  </div>
                )}

                <div style={{ marginTop: '4px' }}>
                  <a
                    href={sub.driveLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ghost"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '0.8rem',
                      padding: '6px 12px',
                      color: 'var(--blue-sky)'
                    }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Google Drive Link
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
