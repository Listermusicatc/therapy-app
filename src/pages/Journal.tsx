import React, { useEffect, useMemo, useState } from "react";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  orderBy,
  query,
  onSnapshot,
  limit,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import styles from "../styles/Journal.module.scss";

const MOODS = [
  { emoji: "😊", label: "Happy", color: "#4CAF50" },
  { emoji: "😌", label: "Calm", color: "#2196F3" },
  { emoji: "😐", label: "Neutral", color: "#9E9E9E" },
  { emoji: "😔", label: "Sad", color: "#FF9800" },
  { emoji: "😤", label: "Frustrated", color: "#F44336" },
  { emoji: "😰", label: "Anxious", color: "#9C27B0" },
  { emoji: "😴", label: "Tired", color: "#607D8B" },
  { emoji: "🤔", label: "Thoughtful", color: "#3F51B5" },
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
  "How are you feeling right now, and why?",
];

type TimestampLike = { seconds: number } | null | undefined;

type JournalEntry = {
  id: string;
  title: string;
  content: string;
  mood: string;
  tags: string[];
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
};

function useDebouncedValue<T>(value: T, delay = 250) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);

  return debounced;
}

const Journal = () => {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMood, setSelectedMood] = useState("");

  const [showPrompts, setShowPrompts] = useState(false);
  const [currentPrompt, setCurrentPrompt] = useState("");

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [mood, setMood] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");

  const debouncedSearch = useDebouncedValue(searchTerm, 250);

  // ---- Real-time listener (10x feel) ----
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    setLoading(true);

    const q = query(
      collection(db, "users", user.uid, "journal"),
      orderBy("createdAt", "desc"),
      limit(50)
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs.map((d) => {
          const data = d.data() as any;
          return {
            id: d.id,
            title: data.title || "",
            content: data.content || "",
            mood: data.mood || "",
            tags: data.tags || [],
            createdAt: data.createdAt || { seconds: 0 },
            updatedAt: data.updatedAt || { seconds: 0 },
          } as JournalEntry;
        });

        setEntries(docs);
        setLoading(false);
      },
      () => setLoading(false)
    );

    return () => unsub();
  }, []);

  const resetForm = () => {
    setTitle("");
    setContent("");
    setMood("");
    setTags([]);
    setTagInput("");
    setCurrentPrompt("");
    setEditingEntry(null);
    setShowModal(false);
  };

  const getMoodInfo = (moodEmoji: string) => {
    return (
      MOODS.find((m) => m.emoji === moodEmoji) || {
        emoji: moodEmoji,
        label: moodEmoji,
        color: "#666",
      }
    );
  };

  const handlePromptSelect = (prompt: string) => {
    setTitle(prompt);
    setCurrentPrompt(prompt);
    setShowPrompts(false);
    setShowModal(true);
  };

  const handleAddTag = () => {
    const t = tagInput.trim();
    if (!t) return;
    if (!tags.includes(t)) setTags((prev) => [...prev, t]);
    setTagInput("");
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleDelete = async (entryId: string) => {
    if (!window.confirm("Are you sure you want to delete this entry?")) return;
    const user = auth.currentUser;
    if (!user) return;

    await deleteDoc(doc(db, "users", user.uid, "journal", entryId));
    // No need to manually update state – onSnapshot will update automatically
  };

  const handleSave = async () => {
    const user = auth.currentUser;
    if (!user || !title.trim() || !content.trim()) return;

    const payload = {
      title: title.trim(),
      content: content.trim(),
      mood,
      tags: tags.filter((t) => t.trim() !== ""),
      updatedAt: serverTimestamp(),
    };

    if (editingEntry) {
      const ref = doc(db, "users", user.uid, "journal", editingEntry.id);
      await updateDoc(ref, payload);
    } else {
      await addDoc(collection(db, "users", user.uid, "journal"), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }

    resetForm();
  };

  // ---- Filtering (fast + clean) ----
  const filteredEntries = useMemo(() => {
    let filtered = entries;

    if (debouncedSearch) {
      const s = debouncedSearch.toLowerCase();
      filtered = filtered.filter(
        (e) =>
          e.title.toLowerCase().includes(s) ||
          e.content.toLowerCase().includes(s) ||
          e.tags?.some((t) => t.toLowerCase().includes(s))
      );
    }

    if (selectedMood) {
      filtered = filtered.filter((e) => e.mood === selectedMood);
    }

    return filtered;
  }, [entries, debouncedSearch, selectedMood]);

  // ---- Insights (the "10x" row) ----
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  const getWords = (text: string) => {
    const t = (text || "").trim();
    if (!t) return 0;
    return t.split(/\s+/).filter(Boolean).length;
  };

  const formatStreak = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

  const insights = useMemo(() => {
    if (!entries || entries.length === 0) {
      return {
        total: 0,
        last7Count: 0,
        streak: 0,
        topMoodEmoji: "",
        topMoodLabel: "",
        avgWords: 0,
      };
    }

    const now = new Date();
    const today = startOfDay(now);

    const withDates = entries
      .map((e) => ({
        ...e,
        date: new Date(((e.createdAt as any)?.seconds ?? 0) * 1000),
        words: getWords(e.content),
      }))
      .filter((e) => !isNaN(e.date.getTime()))
      .sort((a, b) => b.date.getTime() - a.date.getTime());

    const total = withDates.length;

    const totalWords = withDates.reduce((acc, e) => acc + (e.words || 0), 0);
    const avgWords = total ? Math.round(totalWords / total) : 0;

    // last 7 days (inclusive)
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const last7Count = withDates.filter((e) => startOfDay(e.date) >= sevenDaysAgo).length;

    // top mood in last 14 days
    const fourteenDaysAgo = new Date(today);
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);

    const moodCounts = new Map<string, number>();
    withDates
      .filter((e) => startOfDay(e.date) >= fourteenDaysAgo)
      .forEach((e) => {
        if (!e.mood) return;
        moodCounts.set(e.mood, (moodCounts.get(e.mood) || 0) + 1);
      });

    let topMoodEmoji = "";
    let topMoodCount = 0;
    for (const [emoji, count] of moodCounts.entries()) {
      if (count > topMoodCount) {
        topMoodCount = count;
        topMoodEmoji = emoji;
      }
    }

    const moodInfo = topMoodEmoji ? getMoodInfo(topMoodEmoji) : null;
    const topMoodLabel = moodInfo ? moodInfo.label : "";

    // streak: consecutive days with at least 1 entry
    const daySet = new Set<string>();
    withDates.forEach((e) => daySet.add(startOfDay(e.date).toISOString()));

    let streak = 0;
    for (let i = 0; i < 3650; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      if (daySet.has(startOfDay(d).toISOString())) streak++;
      else break;
    }

    return {
      total,
      last7Count,
      streak,
      topMoodEmoji,
      topMoodLabel,
      avgWords,
    };
  }, [entries]);

  return (
    <div className={styles.journalPage}>
      <div className={styles.mainContent}>
        {/* LEFT COLUMN */}
        <div className={styles.leftCol}>
          <div className={styles.header}>
            <div>
              <h1>📔 My Journal</h1>
              <p>Reflect, grow, and track your journey 🌱</p>
            </div>

            <div className={styles.headerActions}>
              <button
                className={styles.promptsBtn}
                onClick={() => setShowPrompts((v) => !v)}
              >
                💡 Prompts
              </button>
              <button
                className={styles.newEntryBtn}
                onClick={() => {
                  setShowModal(true);
                  setEditingEntry(null);
                  setCurrentPrompt("");
                }}
              >
                ✍️ New Entry
              </button>
            </div>
          </div>

          {/* Insights row */}
          <div className={styles.insightsRow}>
            <div className={styles.insightCard}>
              <div className={styles.insightTop}>
                <span className={styles.insightTitle}>Total entries</span>
                <span className={styles.insightIcon}>📚</span>
              </div>
              <div className={styles.insightValue}>{insights.total}</div>
              <div className={styles.insightSub}>Your journal archive</div>
            </div>

            <div className={styles.insightCard}>
              <div className={styles.insightTop}>
                <span className={styles.insightTitle}>Last 7 days</span>
                <span className={styles.insightIcon}>🗓️</span>
              </div>
              <div className={styles.insightValue}>{insights.last7Count}</div>
              <div className={styles.insightSub}>Entries this week</div>
            </div>

            <div className={styles.insightCard}>
              <div className={styles.insightTop}>
                <span className={styles.insightTitle}>Streak</span>
                <span className={styles.insightIcon}>🔥</span>
              </div>
              <div className={styles.insightValue}>{formatStreak(insights.streak)}</div>
              <div className={styles.insightSub}>Consecutive journaling days</div>
            </div>

            <div className={styles.insightCard}>
              <div className={styles.insightTop}>
                <span className={styles.insightTitle}>Top mood (14d)</span>
                <span className={styles.insightIcon}>
                  {insights.topMoodEmoji ? insights.topMoodEmoji : "🙂"}
                </span>
              </div>
              <div className={styles.insightValue}>
                {insights.topMoodEmoji ? insights.topMoodLabel : "—"}
              </div>
              <div className={styles.insightSub}>Most frequent recently</div>
            </div>

            <div className={styles.insightCard}>
              <div className={styles.insightTop}>
                <span className={styles.insightTitle}>Avg words</span>
                <span className={styles.insightIcon}>✍️</span>
              </div>
              <div className={styles.insightValue}>{insights.avgWords}</div>
              <div className={styles.insightSub}>Per entry</div>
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
                {MOODS.map((m) => (
                  <option key={m.emoji} value={m.emoji}>
                    {m.emoji} {m.label}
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
              <h3>{entries.length === 0 ? "Start Your Journey" : "No entries found"}</h3>
              <p>
                {entries.length === 0
                  ? "Your first journal entry awaits. What's on your mind today?"
                  : "Try adjusting your search or filter criteria."}
              </p>

              {entries.length === 0 && (
                <button className={styles.newEntryBtn} onClick={() => setShowModal(true)}>
                  Write Your First Entry
                </button>
              )}
            </div>
          ) : (
            <div className={styles.entryGrid}>
              {filteredEntries.map((entry) => {
                const moodInfo = getMoodInfo(entry.mood);
                const ts = (entry.createdAt as any)?.seconds ?? 0;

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
                          {new Date(ts * 1000).toLocaleDateString("en-US", {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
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
                            setCurrentPrompt("");
                            setShowModal(true);
                          }}
                          aria-label="Edit entry"
                        >
                          ✏️
                        </button>

                        <button
                          className={styles.deleteBtn}
                          onClick={() => handleDelete(entry.id)}
                          aria-label="Delete entry"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>

                    <h3 className={styles.entryTitle}>{entry.title}</h3>

                    {entry.tags && entry.tags.length > 0 && (
                      <div className={styles.tags}>
                        {entry.tags.map((tag, idx) => (
                          <span key={idx} className={styles.tag}>
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}

                    <p className={styles.entryContent}>
                      {entry.content.length > 150
                        ? `${entry.content.substring(0, 150)}...`
                        : entry.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN */}
        <aside className={styles.timeline}>
          <h2>🗓️ Timeline</h2>
          <ul>
            {entries.map((e) => {
              const ts = (e.createdAt as any)?.seconds ?? 0;
              return (
                <li key={e.id}>
                  {new Date(ts * 1000).toLocaleDateString()} — {e.title}
                </li>
              );
            })}
          </ul>
        </aside>

        {/* MODAL */}
        {showModal && (
          <div className={styles.modalOverlay}>
            <div className={styles.modalContent}>
              <div className={styles.modalHeader}>
                <h2>{editingEntry ? "✏️ Edit Entry" : "✍️ New Entry"}</h2>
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
                  {MOODS.map((m) => (
                    <button
                      key={m.emoji}
                      type="button"
                      className={`${styles.moodOption} ${mood === m.emoji ? styles.selected : ""}`}
                      onClick={() => setMood(m.emoji)}
                      style={{
                        borderColor: mood === m.emoji ? m.color : "rgba(255,255,255,0.14)",
                      }}
                    >
                      <span className={styles.moodEmoji}>{m.emoji}</span>
                      <span className={styles.moodLabel}>{m.label}</span>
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
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    className={styles.tagInput}
                  />
                  <button type="button" onClick={handleAddTag} className={styles.addTagBtn}>
                    +
                  </button>
                </div>

                {tags.length > 0 && (
                  <div className={styles.tagList}>
                    {tags.map((t, idx) => (
                      <span key={idx} className={styles.tag}>
                        #{t}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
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
                <small className={styles.charCount}>{content.length} characters</small>
              </div>

              <div className={styles.modalButtons}>
                <button
                  onClick={handleSave}
                  disabled={!title.trim() || !content.trim()}
                  className={styles.saveBtn}
                >
                  {editingEntry ? "💾 Update Entry" : "💾 Save Entry"}
                </button>

                <button onClick={resetForm} className={styles.cancelBtn}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Journal;
