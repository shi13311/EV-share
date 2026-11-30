import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  Globe,
  Ban,
  CalendarDays,
  ShieldCheck
} from 'lucide-react';
import { hostService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const DAYS = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' }
];

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles'
];

export const HostAvailabilityPage = () => {
  const { id } = useParams();

  const [charger, setCharger] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [savingException, setSavingException] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Weekly Schedule State
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [weeklySchedule, setWeeklySchedule] = useState({
    monday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
    tuesday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
    wednesday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
    thursday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
    friday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
    saturday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] },
    sunday: { enabled: true, windows: [{ startTime: '09:00', endTime: '18:00' }] }
  });

  // Date Exceptions State
  const [exceptions, setExceptions] = useState([]);
  const [newExceptionDate, setNewExceptionDate] = useState('');
  const [newExceptionType, setNewExceptionType] = useState('CLOSED');
  const [newExceptionReason, setNewExceptionReason] = useState('');
  const [newExceptionWindows, setNewExceptionWindows] = useState([{ startTime: '10:00', endTime: '16:00' }]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch Charger Info
      const chargerRes = await hostService.getChargerById(id);
      setCharger(chargerRes.data?.charger);

      // Fetch Schedule
      const scheduleRes = await hostService.getChargerAvailabilitySchedule(id);
      if (scheduleRes.data?.data) {
        if (scheduleRes.data.data.timezone) {
          setTimezone(scheduleRes.data.data.timezone);
        }
        if (scheduleRes.data.data.weeklySchedule) {
          setWeeklySchedule(scheduleRes.data.data.weeklySchedule);
        }
      }

      // Fetch Exceptions
      const exceptionsRes = await hostService.getChargerExceptions(id);
      setExceptions(exceptionsRes.data?.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load availability configuration');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const handleDayToggle = (dayKey) => {
    setWeeklySchedule((prev) => ({
      ...prev,
      [dayKey]: {
        ...prev[dayKey],
        enabled: !prev[dayKey].enabled
      }
    }));
  };

  const handleAddWindow = (dayKey) => {
    setWeeklySchedule((prev) => {
      const currentWindows = prev[dayKey]?.windows || [];
      return {
        ...prev,
        [dayKey]: {
          ...prev[dayKey],
          windows: [...currentWindows, { startTime: '09:00', endTime: '18:00' }]
        }
      };
    });
  };

  const handleRemoveWindow = (dayKey, index) => {
    setWeeklySchedule((prev) => {
      const currentWindows = prev[dayKey]?.windows || [];
      return {
        ...prev,
        [dayKey]: {
          ...prev[dayKey],
          windows: currentWindows.filter((_, i) => i !== index)
        }
      };
    });
  };

  const handleWindowChange = (dayKey, index, field, value) => {
    setWeeklySchedule((prev) => {
      const currentWindows = [...(prev[dayKey]?.windows || [])];
      currentWindows[index] = { ...currentWindows[index], [field]: value };
      return {
        ...prev,
        [dayKey]: {
          ...prev[dayKey],
          windows: currentWindows
        }
      };
    });
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    try {
      setSavingSchedule(true);
      setError(null);
      setSuccess(null);

      // Client-side cross-midnight validation
      for (const day of DAYS) {
        const config = weeklySchedule[day.key];
        if (config?.enabled && config.windows?.length > 0) {
          for (const win of config.windows) {
            if (win.startTime >= win.endTime) {
              throw new Error(`On ${day.label}, start time (${win.startTime}) must be strictly earlier than end time (${win.endTime}). Cross-midnight windows are not supported.`);
            }
          }
        }
      }

      await hostService.updateChargerAvailabilitySchedule(id, {
        timezone,
        weeklySchedule
      });

      setSuccess('Weekly availability schedule updated successfully.');
    } catch (err) {
      setError(err.message || 'Failed to save weekly schedule');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleAddException = async (e) => {
    e.preventDefault();
    if (!newExceptionDate) {
      setError('Please select a date for the exception');
      return;
    }

    try {
      setSavingException(true);
      setError(null);
      setSuccess(null);

      if (newExceptionType === 'OPEN') {
        for (const win of newExceptionWindows) {
          if (win.startTime >= win.endTime) {
            throw new Error(`Start time (${win.startTime}) must be earlier than end time (${win.endTime})`);
          }
        }
      }

      const payload = {
        date: newExceptionDate,
        type: newExceptionType,
        reason: newExceptionReason,
        windows: newExceptionType === 'OPEN' ? newExceptionWindows : []
      };

      const res = await hostService.upsertChargerException(id, payload);
      setSuccess(`Date exception for ${newExceptionDate} saved successfully.`);

      // Reset form
      setNewExceptionDate('');
      setNewExceptionReason('');
      setNewExceptionType('CLOSED');

      // Refresh list
      const exceptionsRes = await hostService.getChargerExceptions(id);
      setExceptions(exceptionsRes.data?.data || []);
    } catch (err) {
      setError(err.message || 'Failed to save date exception');
    } finally {
      setSavingException(false);
    }
  };

  const handleDeleteException = async (exceptionId, dateStr) => {
    if (!window.confirm(`Remove exception for ${dateStr}?`)) return;

    try {
      setError(null);
      setSuccess(null);
      await hostService.deleteChargerException(id, exceptionId);
      setSuccess(`Exception for ${dateStr} removed.`);
      setExceptions((prev) => prev.filter((e) => e._id !== exceptionId));
    } catch (err) {
      setError(err.message || 'Failed to delete exception');
    }
  };

  if (loading) {
    return (
      <div className="chargers-page-container">
        <LoadingSpinner size="large" message="Loading availability configuration..." />
      </div>
    );
  }

  return (
    <div className="chargers-page-container">
      {/* Header */}
      <div className="chargers-header-row">
        <div>
          <Link to={`/host/chargers/${id}`} className="btn btn-outline btn-sm mb-2">
            <ArrowLeft size={16} /> Back to Charger Details
          </Link>
          <h1 className="page-title">Availability & Schedule</h1>
          <p className="text-sm text-muted">
            Configure weekly recurring operational windows and specific date exceptions for{' '}
            <strong>{charger?.title}</strong>.
          </p>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="auth-alert alert-error mb-4">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="auth-alert alert-success mb-4">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      {/* Weekly Schedule Form */}
      <div className="availability-card mb-6">
        <div className="card-header-flex">
          <div className="flex items-center gap-2">
            <Clock className="text-primary" size={20} />
            <h2 className="text-lg font-bold">Weekly Recurring Schedule</h2>
          </div>
          <div className="flex items-center gap-2">
            <Globe size={16} className="text-muted" />
            <label className="text-xs text-muted font-semibold">Timezone:</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="select-input-sm"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form onSubmit={handleSaveSchedule} className="mt-4">
          <div className="weekly-days-list">
            {DAYS.map((day) => {
              const dayConfig = weeklySchedule[day.key] || { enabled: false, windows: [] };
              return (
                <div
                  key={day.key}
                  className={`day-schedule-row ${dayConfig.enabled ? 'day-enabled' : 'day-disabled'}`}
                >
                  <div className="day-toggle-col">
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={dayConfig.enabled}
                        onChange={() => handleDayToggle(day.key)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                    <span className="day-name">{day.label}</span>
                  </div>

                  <div className="day-windows-col">
                    {dayConfig.enabled ? (
                      <div className="windows-container">
                        {dayConfig.windows?.map((win, idx) => (
                          <div key={idx} className="window-time-row">
                            <input
                              type="time"
                              value={win.startTime}
                              onChange={(e) =>
                                handleWindowChange(day.key, idx, 'startTime', e.target.value)
                              }
                              className="time-input"
                              required
                            />
                            <span className="text-muted text-xs">to</span>
                            <input
                              type="time"
                              value={win.endTime}
                              onChange={(e) =>
                                handleWindowChange(day.key, idx, 'endTime', e.target.value)
                              }
                              className="time-input"
                              required
                            />
                            {dayConfig.windows.length > 1 && (
                              <button
                                type="button"
                                className="btn-icon-danger"
                                onClick={() => handleRemoveWindow(day.key, idx)}
                                title="Remove window"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          className="btn-add-window"
                          onClick={() => handleAddWindow(day.key)}
                        >
                          <Plus size={12} /> Add Window
                        </button>
                      </div>
                    ) : (
                      <span className="text-muted text-xs italic">Closed all day</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex justify-end">
            <button type="submit" className="btn btn-primary" disabled={savingSchedule}>
              <Save size={16} /> {savingSchedule ? 'Saving...' : 'Save Weekly Schedule'}
            </button>
          </div>
        </form>
      </div>

      {/* Date-Specific Exceptions & Blocks */}
      <div className="availability-card">
        <div className="card-header-flex">
          <div className="flex items-center gap-2">
            <CalendarDays className="text-primary" size={20} />
            <h2 className="text-lg font-bold">Date-Specific Exceptions & Blocked Days</h2>
          </div>
        </div>
        <p className="text-xs text-muted mt-1">
          Override weekly rules for holidays, scheduled maintenance, or special hours on specific dates.
        </p>

        {/* Existing Exceptions Table */}
        <div className="mt-4">
          {exceptions.length === 0 ? (
            <p className="text-xs text-muted italic bg-light p-3 rounded">
              No date exceptions configured yet. Standard weekly schedule applies to all dates.
            </p>
          ) : (
            <div className="exceptions-table-wrapper">
              <table className="exceptions-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Operating Hours</th>
                    <th>Reason</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {exceptions.map((exc) => (
                    <tr key={exc._id}>
                      <td className="font-semibold text-sm">{exc.date}</td>
                      <td>
                        <span
                          className={`badge ${
                            exc.type === 'CLOSED' ? 'badge-danger' : 'badge-success'
                          }`}
                        >
                          {exc.type === 'CLOSED' ? 'Closed All Day' : 'Custom Hours'}
                        </span>
                      </td>
                      <td className="text-xs">
                        {exc.type === 'CLOSED'
                          ? '—'
                          : exc.windows?.map((w, i) => `${w.startTime} - ${w.endTime}`).join(', ') || '—'}
                      </td>
                      <td className="text-xs text-muted">{exc.reason || 'None specified'}</td>
                      <td>
                        <button
                          type="button"
                          className="btn-icon-danger"
                          onClick={() => handleDeleteException(exc._id, exc.date)}
                          title="Delete exception"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Add Exception Form */}
        <div className="add-exception-box mt-6">
          <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
            <Plus size={16} /> Add Date Exception
          </h3>
          <form onSubmit={handleAddException} className="exception-form-grid">
            <div className="form-group">
              <label className="form-label">Date (YYYY-MM-DD)</label>
              <input
                type="date"
                value={newExceptionDate}
                onChange={(e) => setNewExceptionDate(e.target.value)}
                min={new Date().toISOString().slice(0, 10)}
                className="form-input"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Exception Type</label>
              <select
                value={newExceptionType}
                onChange={(e) => setNewExceptionType(e.target.value)}
                className="form-input"
              >
                <option value="CLOSED">CLOSED (Block / Holiday / Maintenance)</option>
                <option value="OPEN">OPEN (Special Opening Hours)</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Reason / Notes (Optional)</label>
              <input
                type="text"
                value={newExceptionReason}
                onChange={(e) => setNewExceptionReason(e.target.value)}
                placeholder="e.g., Annual Grid Maintenance"
                className="form-input"
                maxLength={200}
              />
            </div>

            {newExceptionType === 'OPEN' && (
              <div className="form-group full-width">
                <label className="form-label">Special Operational Windows</label>
                {newExceptionWindows.map((win, idx) => (
                  <div key={idx} className="window-time-row mb-2">
                    <input
                      type="time"
                      value={win.startTime}
                      onChange={(e) => {
                        const updated = [...newExceptionWindows];
                        updated[idx].startTime = e.target.value;
                        setNewExceptionWindows(updated);
                      }}
                      className="time-input"
                      required
                    />
                    <span className="text-muted text-xs">to</span>
                    <input
                      type="time"
                      value={win.endTime}
                      onChange={(e) => {
                        const updated = [...newExceptionWindows];
                        updated[idx].endTime = e.target.value;
                        setNewExceptionWindows(updated);
                      }}
                      className="time-input"
                      required
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="form-group full-width mt-2">
              <button
                type="submit"
                className="btn btn-outline"
                disabled={savingException || !newExceptionDate}
              >
                <Plus size={16} /> {savingException ? 'Adding...' : 'Add Exception'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default HostAvailabilityPage;
