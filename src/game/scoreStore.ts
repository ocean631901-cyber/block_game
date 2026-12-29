import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export const MAX_DISPLAY_NAME_LENGTH = 80;
export const MAX_SCORE = 99999999;
export const MAX_TOTAL_GAMES = 1000000;
export const MAX_TOTAL_LINES = 10000000;
export const MAX_GAME_LINES = 10000;
export const MAX_COMBO = 500;
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export interface UserProfileData {
  uid: string;
  displayName: string;
  bestScore: number;
  totalGames: number;
  totalLines: number;
}

export interface ScoreRecordItem {
  id: string;
  score: number;
  lines: number;
  level: number;
  maxCombo: number;
  startLevel: number;
}

export function sanitizeDisplayName(user: User): string {
  const candidate = user.displayName?.trim() || user.email?.split('@')[0]?.trim() || '플레이어';
  return candidate.slice(0, MAX_DISPLAY_NAME_LENGTH) || '플레이어';
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

export async function ensureUserProfile(user: User): Promise<UserProfileData> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  if (!ID_PATTERN.test(uid)) {
    throw new Error('유효하지 않은 사용자 ID입니다.');
  }

  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    const d = snap.data();
    return {
      uid,
      displayName: typeof d.displayName === 'string' && d.displayName.length > 0
        ? d.displayName.slice(0, MAX_DISPLAY_NAME_LENGTH)
        : sanitizeDisplayName(user),
      bestScore: clampInt(Number(d.bestScore ?? 0), 0, MAX_SCORE),
      totalGames: clampInt(Number(d.totalGames ?? 0), 0, MAX_TOTAL_GAMES),
      totalLines: clampInt(Number(d.totalLines ?? 0), 0, MAX_TOTAL_LINES),
    };
  }

  const initial: UserProfileData = {
    uid,
    displayName: sanitizeDisplayName(user),
    bestScore: 0,
    totalGames: 0,
    totalLines: 0,
  };

  try {
    await setDoc(userRef, {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  return initial;
}

export async function loadTopScores(uid: string): Promise<ScoreRecordItem[]> {
  const path = `users/${uid}/scores`;
  try {
    const q = query(
      collection(db, 'users', uid, 'scores'),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          score: clampInt(Number(data.score ?? 0), 0, MAX_SCORE),
          lines: clampInt(Number(data.lines ?? 0), 0, MAX_GAME_LINES),
          level: clampInt(Number(data.level ?? 1), 1, 20),
          maxCombo: clampInt(Number(data.maxCombo ?? 0), 0, MAX_COMBO),
          startLevel: clampInt(Number(data.startLevel ?? 1), 1, 20),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCompletedGame(
  user: User,
  profile: UserProfileData,
  result: {
    score: number;
    lines: number;
    level: number;
    maxCombo: number;
    startLevel: number;
  },
): Promise<{ updatedProfile: UserProfileData; newRecord: ScoreRecordItem }> {
  const uid = user.uid;
  const scoreId = `g_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const userRef = doc(db, 'users', uid);
  const scoreRef = doc(db, 'users', uid, 'scores', scoreId);

  const safeScore = clampInt(result.score, 0, MAX_SCORE);
  const safeLines = clampInt(result.lines, 0, MAX_GAME_LINES);
  const safeLevel = clampInt(result.level, 1, 20);
  const safeMaxCombo = clampInt(result.maxCombo, 0, MAX_COMBO);
  const safeStartLevel = clampInt(result.startLevel, 1, 20);

  const updatedProfile: UserProfileData = {
    uid,
    displayName: sanitizeDisplayName(user),
    bestScore: Math.max(profile.bestScore, safeScore),
    totalGames: clampInt(profile.totalGames + 1, 0, MAX_TOTAL_GAMES),
    totalLines: clampInt(profile.totalLines + safeLines, 0, MAX_TOTAL_LINES),
  };

  try {
    const batch = writeBatch(db);
    batch.update(userRef, {
      displayName: updatedProfile.displayName,
      bestScore: updatedProfile.bestScore,
      totalGames: updatedProfile.totalGames,
      totalLines: updatedProfile.totalLines,
      updatedAt: serverTimestamp(),
    });
    batch.set(scoreRef, {
      userId: uid,
      score: safeScore,
      lines: safeLines,
      level: safeLevel,
      maxCombo: safeMaxCombo,
      startLevel: safeStartLevel,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/scores/${scoreId}`);
  }

  return {
    updatedProfile,
    newRecord: {
      id: scoreId,
      score: safeScore,
      lines: safeLines,
      level: safeLevel,
      maxCombo: safeMaxCombo,
      startLevel: safeStartLevel,
    },
  };
}
