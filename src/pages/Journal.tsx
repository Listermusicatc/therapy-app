import React, { useEffect, useState } from 'react';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  orderBy,
  query
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import styles from '../styles/Journal.module.scss';

const MOODS = [
  { emoji: '😊', label: 'Happy', color: '#4CAF50' },
  { emoji: '😌', label: 'Calm', color: '#2196F3' },
  { emoji: '😐', label: 'Neutral', color: '#9E9E9E' },
  { emoji: '😔', label: 'Sad', color: '#FF9800' },
  { emoji: '😤', label: 'Frustrated', color: '#F44336' },
  { emoji: '😰', label: 'Anxious', color: '#9C27B0' },
  { emoji: '😴', label: 'Tired', color: '#607D8B' },
  { emoji: '🤔', label: 'Thoughtful', color: '#3F51B5' }
];

const WRITING_PROMPTS = [
  "What made you smile today?",
  "What's something you're grateful for?",
  "Describe a challenge you faced and how you handled it.",
  "What are you looking forward to?",
  "How did you take care of yourself today?",
  "What's a lesson you learned recently?",
  "What would you tell your younger self?",
  "Describe your ideal day.",
  "What's something that surprised you today?",
  "How are you feeling right now, and why?"
];

const Journal = () => {
  const [entries, setEntries] = useState<any[]>([]);
  const [filteredEntries, setFilteredEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<any | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMood, setSelectedMood] = useState('');
  const [showPrompts, setShowPrompts] = useState(false);
  const [currentPrompt, setCurrentPrompt] = useState('');

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  useEffect(() => {
    const fetchEntries = async () => {
      const user = auth.currentUser;
      if (!user) return;

      const q = query(collection(db, 'users', user.uid, 'journal'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      const docs = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          title: data.title || '',
          content: data.content || '',
          mood: data.mood || '',
          tags: data.tags || [],
          createdAt: data.createdAt || { seconds: 0 },
        };
      });

      setEntries(docs);
      setFilteredEntries(docs);
      setLoading(false);
    };

    fetchEntries();
  }, []);

  // Filter entries based on search term and mood
  useEffect(() => {
    let filtered = entries;

    if (searchTerm) {
      filtered = filtered.filter(entry =>
        entry.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        entry.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
        entry.tags?.some((tag: string) => tag.toLowerCase().includes(searchTerm.toLowerCase()))
      );
    }

    if (selectedMood) {
      filtered = filtered.filter(entry => entry.mood === selectedMood);
    }

    setFilteredEntries(filtered);
  }, [entries, searchTerm, selectedMood]);

  const handleSave = async () => {
    const user = auth.currentUser;
    if (!user || !title.trim() || !content.trim()) return;

    const entryData = {
      title: title.trim(),
      content: content.trim(),
      mood,
      tags: tags.filter(tag => tag.trim() !== ''),
      ...(editingEntry ? {} : { createdAt: serverTimestamp() })
    };

    if (editingEntry) {
      const entryRef = doc(db, 'users', user.uid, 'journal', editingEntry.id);
      await updateDoc(entryRef, entryData);
      setEntries(prev =>
        prev.map(e => (e.id === editingEntry.id ? { ...e, ...entryData } : e))
      );
    } else {
      const newDoc = await addDoc(collection(db, 'users', user.uid, 'journal'), entryData);
      const newEntry = {
        id: newDoc.id,
        ...entryData,
        createdAt: { seconds: Date.now() / 1000 }
      };
      setEntries(prev => [newEntry, ...prev]);
    }

    resetForm();
  };

  const handleAddTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags([...tags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter(tag => tag !== tagToRemove));
  };

  const handlePromptSelect = (prompt: string) => {
    setTitle(prompt);
    setCurrentPrompt(prompt);
    setShowPrompts(false);
  };

  const handleDelete = async (entryId: string) => {
    if (!window.confirm('Are you sure you want to delete this entry?')) return;
    const user = auth.currentUser;
    if (!user) return;

    await deleteDoc(doc(db, 'users', user.uid, 'journal', entryId));
    setEntries(prev => prev.filter(e => e.id !== entryId));
  };

  const resetForm = () => {
    setTitle('');
    setContent('');
    setMood('');
    setTags([]);
    setTagInput('');
    setCurrentPrompt('');
    setEditingEntry(null);
    setShowModal(false);
  };

  const getMoodInfo = (moodEmoji: string) => {
    return MOODS.find(m => m.emoji === moodEmoji) || { emoji: moodEmoji, label: moodEmoji, color: '#666' };
  };

  return (
    <div className={styles.journalPage}>
      <div className={styles.mainContent}>
        <div className={styles.header}>
          <div>
            <h1>📔 My Journal</h1>
            <p>Reflect, grow, and track your journey 🌱</p>
          </div>
          <div className={styles.headerActions}>
            <button
              className={styles.promptsBtn}
              onClick={() => setShowPrompts(!showPrompts)}
            >
              💡 Prompts
            </button>
            <button className={styles.newEntryBtn} onClick={() => setShowModal(true)}>
              ✍️ New Entry
            </button>
          </div>
        </div>

        {showPrompts && (
          <div className={styles.promptsSection}>
            <h3>Writing Prompts</h3>
            <div className={styles.promptsGrid}>
              {WRITING_PROMPTS.map((prompt, index) => (
                <button
                  key={index}
                  className={styles.promptBtn}
                  onClick={() => handlePromptSelect(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={styles.filters}>
          <div className={styles.searchBox}>
            <input
              type="text"
              placeholder="Search entries..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={styles.searchInput}
            />
          </div>
          <div className={styles.moodFilter}>
            <select
              value={selectedMood}
              onChange={(e) => setSelectedMood(e.target.value)}
              className={styles.moodSelect}
            >
              <option value="">All Moods</option>
              {MOODS.map(mood => (
                <option key={mood.emoji} value={mood.emoji}>
                  {mood.emoji} {mood.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className={styles.loading}>Loading your thoughts...</div>
        ) : filteredEntries.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>📝</div>
            <h3>{entries.length === 0 ? 'Start Your Journey' : 'No entries found'}</h3>
            <p>
              {entries.length === 0
                ? 'Your first journal entry awaits. What\'s on your mind today?'
                : 'Try adjusting your search or filter criteria.'
              }
            </p>
            {entries.length === 0 && (
              <button className={styles.newEntryBtn} onClick={() => setShowModal(true)}>
                Write Your First Entry
              </button>
            )}
          </div>
        ) : (
          <div className={styles.entryGrid}>
            {filteredEntries.map(entry => {
              const moodInfo = getMoodInfo(entry.mood);
              return (
                <div key={entry.id} className={styles.entryCard}>
                  <div className={styles.entryHeader}>
                    <div className={styles.entryMeta}>
                      <div
                        className={styles.moodBadge}
                        style={{ backgroundColor: moodInfo.color }}
                      >
                        {entry.mood} {moodInfo.label}
                      </div>
                      <span className={styles.date}>
                        {new Date(entry.createdAt?.seconds * 1000).toLocaleDateString('en-US', {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric'
                        })}
                      </span>
                    </div>
                    <div className={styles.entryActions}>
                      <button
                        className={styles.editBtn}
                        onClick={() => {
                          setTitle(entry.title);
                          setContent(entry.content);
                          setMood(entry.mood);
                          setTags(entry.tags || []);
                          setEditingEntry(entry);
                          setShowModal(true);
                        }}
                      >
                        ✏️
                      </button>
                      <button
                        className={styles.deleteBtn}
                        onClick={() => handleDelete(entry.id)}
                      >
                        🗑️
                      </button>
                    </div>
                  </div>

                  <h3 className={styles.entryTitle}>{entry.title}</h3>

                  {entry.tags && entry.tags.length > 0 && (
                    <div className={styles.tags}>
                      {entry.tags.map((tag: string, index: number) => (
                        <span key={index} className={styles.tag}>
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className={styles.entryContent}>
                    {entry.content.length > 150
                      ? `${entry.content.substring(0, 150)}...`
                      : entry.content
                    }
                  </p>
                </div>
              );
            })}
          </div>
        )}
        </div>

        <aside className={styles.timeline}>
          <h2>🗓️ Timeline</h2>
          <ul>
            {entries.map(entry => (
              <li key={entry.id}>
                {new Date(entry.createdAt?.seconds * 1000).toLocaleDateString()} — {entry.title}
              </li>
            ))}
          </ul>
        </aside>

        {showModal && (
          <div className={styles.modalOverlay}>
            <div className={styles.modalContent}>
              <div className={styles.modalHeader}>
                <h2>{editingEntry ? '✏️ Edit Entry' : '✍️ New Entry'}</h2>
                {currentPrompt && (
                  <div className={styles.currentPrompt}>
                    <small>Using prompt: "{currentPrompt}"</small>
                  </div>
                )}
              </div>

              <div className={styles.formGroup}>
                <label>Title</label>
                <input
                  type="text"
                  placeholder="What's this entry about?"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={styles.titleInput}
                />
              </div>

              <div className={styles.formGroup}>
                <label>How are you feeling?</label>
                <div className={styles.moodGrid}>
                  {MOODS.map(moodOption => (
                    <button
                      key={moodOption.emoji}
                      type="button"
                      className={`${styles.moodOption} ${mood === moodOption.emoji ? styles.selected : ''}`}
                      onClick={() => setMood(moodOption.emoji)}
                      style={{ borderColor: mood === moodOption.emoji ? moodOption.color : '#e1e8ed' }}
                    >
                      <span className={styles.moodEmoji}>{moodOption.emoji}</span>
                      <span className={styles.moodLabel}>{moodOption.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.formGroup}>
                <label>Tags (optional)</label>
                <div className={styles.tagsInput}>
                  <input
                    type="text"
                    placeholder="Add a tag..."
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleAddTag()}
                    className={styles.tagInput}
                  />
                  <button type="button" onClick={handleAddTag} className={styles.addTagBtn}>
                    +
                  </button>
                </div>
                {tags.length > 0 && (
                  <div className={styles.tagList}>
                    {tags.map((tag, index) => (
                      <span key={index} className={styles.tag}>
                        #{tag}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          className={styles.removeTag}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className={styles.formGroup}>
                <label>Your thoughts</label>
                <textarea
                  placeholder="Write freely... what's on your mind?"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className={styles.contentTextarea}
                  rows={8}
                />
                <small className={styles.charCount}>
                  {content.length} characters
                </small>
              </div>

              <div className={styles.modalButtons}>
                <button
                  onClick={handleSave}
                  disabled={!title.trim() || !content.trim()}
                  className={styles.saveBtn}
                >
                  {editingEntry ? '💾 Update Entry' : '💾 Save Entry'}
                </button>
                <button onClick={resetForm} className={styles.cancelBtn}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
  );
};

export default Journal;
