import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronsDown,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameBoard } from './components/GameBoard';
import { PiecePreview } from './components/PiecePreview';
import { auth, googleProvider } from './firebase';
import { gameAudio } from './game/audio';
import {
  computeGhostY,
  createBag,
  createEmptyBoard,
  findFullRows,
  getDropIntervalMs,
  getLineClearScore,
  isValidPosition,
  loadBestScore,
  lockPieceToBoard,
  removeRows,
  saveBestScore,
  spawnPiece,
  tryRotate,
} from './game/engine';
import {
  ensureUserProfile,
  loadTopScores,
  sanitizeDisplayName,
  saveCompletedGame,
  ScoreRecordItem,
  UserProfileData,
} from './game/scoreStore';
import {
  ActivePiece,
  BoardGrid,
  ClearToast,
  DIFFICULTY_PRESETS,
  GameStatus,
  SnapshotState,
  TetrominoType,
} from './game/types';

const LOCK_DELAY_MS = 480;
const MAX_LOCK_RESETS = 15;
const CLEAR_ANIM_MS = 175;
const DAS_MS = 145;
const ARR_MS = 42;
const SOFT_DROP_MS = 42;

interface InternalGameState {
  status: GameStatus;
  board: BoardGrid;
  active: ActivePiece | null;
  holdPiece: TetrominoType | null;
  canHold: boolean;
  bag: TetrominoType[];
  nextQueue: TetrominoType[];
  score: number;
  bestScore: number;
  startLevel: number;
  level: number;
  lines: number;
  combo: number;
  maxCombo: number;
  gravityTimer: number;
  lockTimer: number;
  lockResets: number;
  isGrounded: boolean;
  clearingRows: number[];
  clearTimer: number;
  lastToast: ClearToast | null;
  toastCounter: number;
  isNewBest: boolean;
  dropFlash: number;
  softDropping: boolean;
  softDropTimer: number;
  dasDir: -1 | 0 | 1;
  dasTimer: number;
  arrTimer: number;
}

function fillQueue(state: InternalGameState): void {
  while (state.nextQueue.length < 5) {
    if (state.bag.length === 0) {
      state.bag = createBag();
    }
    const next = state.bag.pop();
    if (next) state.nextQueue.push(next);
  }
}

function buildInitialState(bestScore: number, startLevel = 1): InternalGameState {
  const s: InternalGameState = {
    status: GameStatus.TitleMenu,
    board: createEmptyBoard(),
    active: null,
    holdPiece: null,
    canHold: true,
    bag: createBag(),
    nextQueue: [],
    score: 0,
    bestScore,
    startLevel,
    level: startLevel,
    lines: 0,
    combo: 0,
    maxCombo: 0,
    gravityTimer: 0,
    lockTimer: 0,
    lockResets: 0,
    isGrounded: false,
    clearingRows: [],
    clearTimer: 0,
    lastToast: null,
    toastCounter: 0,
    isNewBest: false,
    dropFlash: 0,
    softDropping: false,
    softDropTimer: 0,
    dasDir: 0,
    dasTimer: 0,
    arrTimer: 0,
  };
  fillQueue(s);
  return s;
}

function toSnapshot(s: InternalGameState): SnapshotState {
  return {
    status: s.status,
    board: s.board,
    active: s.active,
    ghostY: s.active ? computeGhostY(s.board, s.active) : 0,
    holdPiece: s.holdPiece,
    canHold: s.canHold,
    nextQueue: s.nextQueue.slice(0, 3),
    score: s.score,
    bestScore: s.bestScore,
    level: s.level,
    lines: s.lines,
    combo: s.combo,
    maxCombo: s.maxCombo,
    clearingRows: s.clearingRows,
    clearProgress: s.clearingRows.length > 0 ? Math.min(1, s.clearTimer / CLEAR_ANIM_MS) : 0,
    lastToast: s.lastToast,
    isNewBest: s.isNewBest,
    dropFlash: s.dropFlash,
  };
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export default function App() {
  const [selectedStartLevel, setSelectedStartLevel] = useState<number>(1);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [showGhost, setShowGhost] = useState<boolean>(true);

  // Firebase Auth & Profile state
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [topScores, setTopScores] = useState<ScoreRecordItem[]>([]);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const userRef = useRef<User | null>(null);
  const profileRef = useRef<UserProfileData | null>(null);
  const scorePersistedRef = useRef<boolean>(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const stateRef = useRef<InternalGameState | null>(null);
  if (stateRef.current === null) {
    stateRef.current = buildInitialState(loadBestScore(), 1);
  }

  const [snapshot, setSnapshot] = useState<SnapshotState>(() => toSnapshot(stateRef.current!));
  const [scoreBumpKey, setScoreBumpKey] = useState<number>(0);
  const prevScoreRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const emitSnapshot = useCallback(() => {
    if (stateRef.current) {
      const next = toSnapshot(stateRef.current);
      if (next.score !== prevScoreRef.current) {
        if (next.score > prevScoreRef.current) {
          setScoreBumpKey((k) => k + 1);
        }
        prevScoreRef.current = next.score;
      }
      setSnapshot(next);
    }
  }, []);

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (nextUser) {
        try {
          const loadedProfile = await ensureUserProfile(nextUser);
          setProfile(loadedProfile);

          const localBest = loadBestScore();
          const mergedBest = Math.max(loadedProfile.bestScore, localBest);
          if (stateRef.current) {
            stateRef.current.bestScore = Math.max(stateRef.current.bestScore, mergedBest);
            emitSnapshot();
          }
          if (mergedBest > localBest) {
            saveBestScore(mergedBest);
          }

          const records = await loadTopScores(nextUser.uid);
          setTopScores(records);
        } catch (err) {
          console.error('Failed to load user profile:', err);
          setAuthError('계정 기록을 불러오지 못했습니다.');
        }
      } else {
        setProfile(null);
        setTopScores([]);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, [emitSnapshot]);

  const handleGoogleLogin = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('브라우저에서 팝업이 차단되었습니다. 팝업을 허용한 뒤 다시 시도해 주세요.');
      } else {
        setAuthError('로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setSaveStatus('idle');
    } catch {
      setAuthError('로그아웃 중 문제가 발생했습니다.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const persistGameResult = useCallback(async (s: InternalGameState) => {
    if (scorePersistedRef.current) return;
    const currentUser = userRef.current;
    const currentProfile = profileRef.current;
    if (!currentUser || !currentProfile) return;

    scorePersistedRef.current = true;
    setSaveStatus('saving');

    try {
      const { updatedProfile, newRecord } = await saveCompletedGame(currentUser, currentProfile, {
        score: s.score,
        lines: s.lines,
        level: s.level,
        maxCombo: s.maxCombo,
        startLevel: s.startLevel,
      });
      setProfile(updatedProfile);
      setTopScores((prev) =>
        [newRecord, ...prev]
          .sort((a, b) => b.score - a.score)
          .slice(0, 5),
      );
      setSaveStatus('saved');
    } catch (err) {
      console.error('Failed to save score:', err);
      setSaveStatus('error');
    }
  }, []);

  const updateBestScore = useCallback((s: InternalGameState) => {
    if (s.score > s.bestScore) {
      s.bestScore = s.score;
      s.isNewBest = true;
      saveBestScore(s.score);
    }
  }, []);

  const triggerGameOver = useCallback(
    (s: InternalGameState) => {
      s.status = GameStatus.GameOver;
      updateBestScore(s);
      gameAudio.gameOver();
      void persistGameResult(s);
    },
    [persistGameResult, updateBestScore],
  );

  const spawnNextPiece = useCallback(
    (s: InternalGameState, forcedType?: TetrominoType) => {
      fillQueue(s);
      const nextType = forcedType ?? s.nextQueue.shift()!;
      fillQueue(s);
      const piece = spawnPiece(nextType);
      s.gravityTimer = 0;
      s.lockTimer = 0;
      s.lockResets = 0;
      s.isGrounded = false;

      if (!isValidPosition(s.board, piece)) {
        const nudged = { ...piece, y: piece.y - 1 };
        if (isValidPosition(s.board, nudged)) {
          s.active = nudged;
        } else {
          s.active = piece;
          triggerGameOver(s);
        }
      } else {
        s.active = piece;
      }
    },
    [triggerGameOver],
  );

  const lockActivePiece = useCallback(
    (s: InternalGameState, isHardDrop: boolean) => {
      if (!s.active) return;

      const { nextBoard, toppedOut } = lockPieceToBoard(s.board, s.active);
      s.board = nextBoard;
      s.active = null;
      s.canHold = true;
      s.isGrounded = false;
      s.lockTimer = 0;
      s.lockResets = 0;

      if (toppedOut) {
        triggerGameOver(s);
        emitSnapshot();
        return;
      }

      const fullRows = findFullRows(s.board);
      if (fullRows.length > 0) {
        s.clearingRows = fullRows;
        s.clearTimer = 0;
        gameAudio.lineClear(fullRows.length);
        emitSnapshot();
        return;
      }

      s.combo = 0;
      if (!isHardDrop) {
        gameAudio.lock();
      }
      spawnNextPiece(s);
      emitSnapshot();
    },
    [emitSnapshot, spawnNextPiece, triggerGameOver],
  );

  const finishLineClear = useCallback(
    (s: InternalGameState) => {
      const count = s.clearingRows.length;
      if (count === 0) return;

      s.board = removeRows(s.board, s.clearingRows);
      s.clearingRows = [];
      s.clearTimer = 0;

      s.combo += 1;
      if (s.combo > s.maxCombo) s.maxCombo = s.combo;

      const { basePoints, label } = getLineClearScore(count, s.level);
      const comboBonus = s.combo > 1 ? 50 * (s.combo - 1) * s.level : 0;
      const gained = basePoints + comboBonus;
      s.score += gained;
      s.lines += count;
      updateBestScore(s);

      s.toastCounter += 1;
      const toastLabel = s.combo > 1 ? `${label} · ${s.combo} 콤보` : label;
      s.lastToast = {
        id: s.toastCounter,
        label: toastLabel,
        points: gained,
      };

      const nextLevel = Math.min(20, s.startLevel + Math.floor(s.lines / 10));
      if (nextLevel > s.level) {
        s.level = nextLevel;
        gameAudio.levelUp();
      }

      spawnNextPiece(s);
      emitSnapshot();
    },
    [emitSnapshot, spawnNextPiece, updateBestScore],
  );

  const resetLockIfGrounded = useCallback((s: InternalGameState) => {
    if (!s.active) return;
    const grounded = !isValidPosition(s.board, { ...s.active, y: s.active.y + 1 });
    if (grounded && s.lockResets < MAX_LOCK_RESETS) {
      s.lockTimer = 0;
      s.lockResets += 1;
    }
    s.isGrounded = grounded;
  }, []);

  const moveHorizontal = useCallback(
    (dir: -1 | 1, playSound = true): boolean => {
      const s = stateRef.current;
      if (!s || s.status !== GameStatus.Playing || !s.active || s.clearingRows.length > 0) {
        return false;
      }
      const candidate = { ...s.active, x: s.active.x + dir };
      if (isValidPosition(s.board, candidate)) {
        s.active = candidate;
        resetLockIfGrounded(s);
        if (playSound) gameAudio.move();
        emitSnapshot();
        return true;
      }
      return false;
    },
    [emitSnapshot, resetLockIfGrounded],
  );

  const rotatePiece = useCallback(
    (dir: 1 | -1) => {
      const s = stateRef.current;
      if (!s || s.status !== GameStatus.Playing || !s.active || s.clearingRows.length > 0) {
        return;
      }
      const rotated = tryRotate(s.board, s.active, dir);
      if (rotated) {
        s.active = rotated;
        resetLockIfGrounded(s);
        gameAudio.rotate();
        emitSnapshot();
      }
    },
    [emitSnapshot, resetLockIfGrounded],
  );

  const stepDown = useCallback(
    (fromSoftDrop: boolean) => {
      const s = stateRef.current;
      if (!s || s.status !== GameStatus.Playing || !s.active || s.clearingRows.length > 0) {
        return;
      }
      const candidate = { ...s.active, y: s.active.y + 1 };
      if (isValidPosition(s.board, candidate)) {
        s.active = candidate;
        s.isGrounded = !isValidPosition(s.board, { ...s.active, y: s.active.y + 1 });
        s.lockTimer = 0;
        if (fromSoftDrop) {
          s.score += 1;
          updateBestScore(s);
          gameAudio.softDrop();
        }
        emitSnapshot();
      } else {
        s.isGrounded = true;
      }
    },
    [emitSnapshot, updateBestScore],
  );

  const hardDrop = useCallback(() => {
    const s = stateRef.current;
    if (!s || s.status !== GameStatus.Playing || !s.active || s.clearingRows.length > 0) {
      return;
    }
    const targetY = computeGhostY(s.board, s.active);
    const distance = Math.max(0, targetY - s.active.y);
    s.active = { ...s.active, y: targetY };
    if (distance > 0) {
      s.score += distance * 2;
      updateBestScore(s);
    }
    s.dropFlash = 1;
    gameAudio.hardDrop();
    lockActivePiece(s, true);
  }, [lockActivePiece, updateBestScore]);

  const holdActivePiece = useCallback(() => {
    const s = stateRef.current;
    if (!s || s.status !== GameStatus.Playing || !s.active || !s.canHold || s.clearingRows.length > 0) {
      return;
    }
    const currentType = s.active.type;
    const prevHold = s.holdPiece;
    s.holdPiece = currentType;
    s.canHold = false;
    gameAudio.hold();
    if (prevHold) {
      spawnNextPiece(s, prevHold);
    } else {
      spawnNextPiece(s);
    }
    emitSnapshot();
  }, [emitSnapshot, spawnNextPiece]);

  const startGame = useCallback(
    (levelOverride?: number) => {
      gameAudio.unlock();
      scorePersistedRef.current = false;
      setSaveStatus('idle');
      prevScoreRef.current = 0;
      const chosenLevel = levelOverride ?? selectedStartLevel;
      const knownBest = Math.max(loadBestScore(), profileRef.current?.bestScore ?? 0);
      const fresh = buildInitialState(knownBest, chosenLevel);
      fresh.status = GameStatus.Playing;
      stateRef.current = fresh;
      lastTimeRef.current = performance.now();
      spawnNextPiece(fresh);
      emitSnapshot();
    },
    [emitSnapshot, selectedStartLevel, spawnNextPiece],
  );

  const togglePause = useCallback(() => {
    const s = stateRef.current;
    if (!s) return;
    if (s.status === GameStatus.Playing) {
      s.status = GameStatus.Paused;
      s.dasDir = 0;
      s.softDropping = false;
      emitSnapshot();
    } else if (s.status === GameStatus.Paused) {
      s.status = GameStatus.Playing;
      lastTimeRef.current = performance.now();
      emitSnapshot();
    }
  }, [emitSnapshot]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      gameAudio.enabled = next;
      return next;
    });
  }, []);

  // Main animation loop
  useEffect(() => {
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(50, Math.max(0, now - lastTimeRef.current));
      lastTimeRef.current = now;

      const s = stateRef.current;
      if (s && s.status === GameStatus.Playing) {
        let dirty = false;

        if (s.dropFlash > 0) {
          s.dropFlash = Math.max(0, s.dropFlash - dt / 180);
          dirty = true;
        }

        if (s.clearingRows.length > 0) {
          s.clearTimer += dt;
          dirty = true;
          if (s.clearTimer >= CLEAR_ANIM_MS) {
            finishLineClear(s);
            rafRef.current = requestAnimationFrame(tick);
            return;
          }
        } else if (s.active) {
          if (s.dasDir !== 0) {
            s.dasTimer += dt;
            if (s.dasTimer >= DAS_MS) {
              s.arrTimer += dt;
              while (s.arrTimer >= ARR_MS) {
                s.arrTimer -= ARR_MS;
                const moved = moveHorizontal(s.dasDir, false);
                if (!moved) break;
              }
            }
          }

          if (s.softDropping) {
            s.softDropTimer += dt;
            if (s.softDropTimer >= SOFT_DROP_MS) {
              s.softDropTimer = 0;
              stepDown(true);
            }
          } else {
            const interval = getDropIntervalMs(s.level);
            s.gravityTimer += dt;
            if (s.gravityTimer >= interval) {
              s.gravityTimer -= interval;
              stepDown(false);
            }
          }

          if (s.active) {
            const groundedNow = !isValidPosition(s.board, { ...s.active, y: s.active.y + 1 });
            s.isGrounded = groundedNow;
            if (groundedNow) {
              s.lockTimer += dt;
              if (s.lockTimer >= LOCK_DELAY_MS) {
                lockActivePiece(s, false);
                rafRef.current = requestAnimationFrame(tick);
                return;
              }
            } else {
              s.lockTimer = 0;
            }
          }
        }

        if (dirty) {
          emitSnapshot();
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [emitSnapshot, finishLineClear, lockActivePiece, moveHorizontal, stepDown]);

  // Keyboard handling
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (!s) return;

      const code = e.code;

      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowDown' ||
        code === 'ArrowUp' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (code === 'KeyP' || code === 'Escape') {
        if (s.status === GameStatus.Playing || s.status === GameStatus.Paused) {
          togglePause();
        }
        return;
      }

      if (s.status === GameStatus.TitleMenu && code === 'Enter') {
        startGame();
        return;
      }

      if (s.status === GameStatus.GameOver && (code === 'Enter' || code === 'Space' || code === 'KeyR')) {
        startGame();
        return;
      }

      if (s.status !== GameStatus.Playing) return;

      if (code === 'ArrowLeft') {
        if (!e.repeat) {
          s.dasDir = -1;
          s.dasTimer = 0;
          s.arrTimer = 0;
          moveHorizontal(-1);
        }
      } else if (code === 'ArrowRight') {
        if (!e.repeat) {
          s.dasDir = 1;
          s.dasTimer = 0;
          s.arrTimer = 0;
          moveHorizontal(1);
        }
      } else if (code === 'ArrowDown') {
        if (!e.repeat) {
          s.softDropping = true;
          s.softDropTimer = 0;
          stepDown(true);
        }
      } else if (code === 'ArrowUp' || code === 'KeyX') {
        if (!e.repeat) rotatePiece(1);
      } else if (code === 'KeyZ') {
        if (!e.repeat) rotatePiece(-1);
      } else if (code === 'Space') {
        if (!e.repeat) hardDrop();
      } else if (code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight') {
        if (!e.repeat) holdActivePiece();
      } else if (code === 'KeyR') {
        if (!e.repeat) startGame();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (!s) return;

      if (e.code === 'ArrowLeft' && s.dasDir === -1) {
        s.dasDir = 0;
      } else if (e.code === 'ArrowRight' && s.dasDir === 1) {
        s.dasDir = 0;
      } else if (e.code === 'ArrowDown') {
        s.softDropping = false;
      }
    };

    const onBlur = () => {
      const s = stateRef.current;
      if (!s) return;
      s.dasDir = 0;
      s.softDropping = false;
    };

    const onVisibility = () => {
      const s = stateRef.current;
      if (document.hidden && s && s.status === GameStatus.Playing) {
        s.status = GameStatus.Paused;
        s.dasDir = 0;
        s.softDropping = false;
        emitSnapshot();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    emitSnapshot,
    hardDrop,
    holdActivePiece,
    moveHorizontal,
    rotatePiece,
    startGame,
    stepDown,
    togglePause,
  ]);

  const startHoldMove = (dir: -1 | 1) => {
    const s = stateRef.current;
    if (!s || s.status !== GameStatus.Playing) return;
    gameAudio.unlock();
    s.dasDir = dir;
    s.dasTimer = 0;
    s.arrTimer = 0;
    moveHorizontal(dir);
  };

  const stopHoldMove = () => {
    const s = stateRef.current;
    if (s) s.dasDir = 0;
  };

  const startHoldSoftDrop = () => {
    const s = stateRef.current;
    if (!s || s.status !== GameStatus.Playing) return;
    gameAudio.unlock();
    s.softDropping = true;
    s.softDropTimer = 0;
    stepDown(true);
  };

  const stopHoldSoftDrop = () => {
    const s = stateRef.current;
    if (s) s.softDropping = false;
  };

  const isPlaying = snapshot.status === GameStatus.Playing;
  const isPaused = snapshot.status === GameStatus.Paused;
  const isGameOver = snapshot.status === GameStatus.GameOver;
  const isTitle = snapshot.status === GameStatus.TitleMenu;
  const displayName = user ? (profile?.displayName ?? sanitizeDisplayName(user)) : null;

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#121417] text-[#F1F3F5]">
      {/* Minimal clean header bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#22262D] px-4 sm:px-8">
        <span
          className="text-lg font-semibold tracking-tight text-[#F1F3F5] whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          브릭 쌓기
        </span>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {authReady && (
            user ? (
              <div className="mr-1 flex items-center gap-2 border-r border-[#262B33] pr-2.5 sm:mr-2 sm:pr-3">
                <span className="max-w-[92px] truncate text-xs font-medium text-[#D1D5DB] sm:max-w-[140px]">
                  {displayName}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={authBusy}
                  aria-label="로그아웃"
                  title="로그아웃"
                  className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-[#9CA3AF] transition-colors duration-150 hover:bg-[#1E2229] hover:text-[#F1F3F5] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">로그아웃</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={authBusy}
                className="mr-1 flex h-8 items-center gap-1.5 rounded-md border border-[#2F3540] bg-[#1A1E24] px-2.5 text-xs font-medium text-[#E5E7EB] transition-colors duration-150 hover:bg-[#232830] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>로그인</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => setShowGhost((g) => !g)}
            aria-label={showGhost ? '낙하 가이드 끄기' : '낙하 가이드 켜기'}
            title={showGhost ? '낙하 가이드 끄기' : '낙하 가이드 켜기'}
            className="flex h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-[#9CA3AF] transition-colors duration-150 hover:bg-[#1E2229] hover:text-[#F1F3F5] whitespace-nowrap shrink-0"
          >
            {showGhost ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            <span className="hidden sm:inline">가이드</span>
          </button>

          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? '소리 끄기' : '소리 켜기'}
            title={soundEnabled ? '소리 끄기' : '소리 켜기'}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#9CA3AF] transition-colors duration-150 hover:bg-[#1E2229] hover:text-[#F1F3F5] shrink-0"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {(isPlaying || isPaused) && (
            <>
              <button
                type="button"
                onClick={togglePause}
                aria-label={isPaused ? '계속하기' : '일시정지'}
                title={isPaused ? '계속하기' : '일시정지'}
                className="flex h-9 w-9 items-center justify-center rounded-md text-[#9CA3AF] transition-colors duration-150 hover:bg-[#1E2229] hover:text-[#F1F3F5] shrink-0"
              >
                {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => startGame()}
                aria-label="다시 시작"
                title="다시 시작"
                className="flex h-9 w-9 items-center justify-center rounded-md text-[#9CA3AF] transition-colors duration-150 hover:bg-[#1E2229] hover:text-[#F1F3F5] shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main game stage */}
      <main className="flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-2.5 sm:py-4">
        {/* Desktop 3-column architectural layout */}
        <div className="flex w-full max-w-[940px] items-start justify-center gap-8 xl:gap-12">
          {/* Left Column: Hold + Controls */}
          <aside className="hidden w-48 shrink-0 flex-col gap-6 pt-1 lg:flex">
            <section>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-sm font-medium text-[#D1D5DB]">보관</h2>
                <span className="text-xs text-[#6B7280]" style={{ fontFamily: 'var(--font-mono)' }}>
                  C
                </span>
              </div>
              <button
                type="button"
                onClick={holdActivePiece}
                disabled={!isPlaying || !snapshot.canHold}
                className="flex h-24 w-full items-center justify-center rounded-lg border border-[#242830] bg-[#181B20] transition-colors duration-150 hover:border-[#343A45] disabled:cursor-default disabled:hover:border-[#242830]"
                aria-label="현재 블록 보관하기"
              >
                <PiecePreview type={snapshot.holdPiece} dimmed={!snapshot.canHold} />
              </button>
            </section>

            <div className="h-px w-full bg-[#22262D]" />

            <section>
              <h2 className="mb-3 text-sm font-medium text-[#D1D5DB]">조작법</h2>
              <dl className="space-y-2.5 text-xs text-[#9CA3AF]">
                <div className="flex items-center justify-between">
                  <dt>이동</dt>
                  <dd className="text-[#D1D5DB]" style={{ fontFamily: 'var(--font-mono)' }}>
                    ← / →
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt>회전</dt>
                  <dd className="text-[#D1D5DB]" style={{ fontFamily: 'var(--font-mono)' }}>
                    ↑ · Z
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt>빠르게 내리기</dt>
                  <dd className="text-[#D1D5DB]" style={{ fontFamily: 'var(--font-mono)' }}>
                    ↓
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt>즉시 낙하</dt>
                  <dd className="text-[#D1D5DB]" style={{ fontFamily: 'var(--font-mono)' }}>
                    Space
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt>보관</dt>
                  <dd className="text-[#D1D5DB]" style={{ fontFamily: 'var(--font-mono)' }}>
                    C
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt>일시정지</dt>
                  <dd className="text-[#D1D5DB]" style={{ fontFamily: 'var(--font-mono)' }}>
                    P
                  </dd>
                </div>
              </dl>
            </section>
          </aside>

          {/* Center Column: Prominent Live Score HUD + 10x20 Game Board */}
          <div className="flex shrink-0 flex-col items-center">
            {/* Live Score Bar always visible above the board across all screen sizes */}
            <div className="mb-2 flex w-[min(78vw,calc((100dvh-19.5rem)*0.5))] max-w-[360px] items-center justify-between rounded-lg border border-[#282D36] bg-[#181B20] px-3.5 py-2 sm:w-[320px] lg:w-[min(340px,calc((100dvh-11.5rem)*0.5))]">
              <div className="flex flex-col">
                <span className="text-[11px] leading-none text-[#8B929E]">
                  {isPlaying || isPaused ? '현재 점수' : '점수'}
                </span>
                <span
                  key={scoreBumpKey}
                  className={`mt-1 inline-block origin-left text-xl font-bold leading-none tabular-nums sm:text-2xl ${
                    snapshot.isNewBest && snapshot.score > 0 ? 'text-[#E5A93C]' : 'text-[#F8FAFC]'
                  } ${scoreBumpKey > 0 ? 'animate-score-bump' : ''}`}
                  style={{ fontFamily: 'var(--font-mono)' }}
                  aria-live="polite"
                >
                  {snapshot.score.toLocaleString()}
                </span>
              </div>

              <div className="flex items-center gap-3.5 text-right">
                <div>
                  <div className="text-[10px] leading-none text-[#8B929E]">레벨</div>
                  <div
                    className="mt-1 text-sm font-semibold leading-none tabular-nums text-[#E5A93C]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {snapshot.level}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] leading-none text-[#8B929E]">줄</div>
                  <div
                    className="mt-1 text-sm font-semibold leading-none tabular-nums text-[#E5E7EB]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {snapshot.lines}
                  </div>
                </div>
                <div className="hidden sm:block">
                  <div className="text-[10px] leading-none text-[#8B929E]">최고</div>
                  <div
                    className="mt-1 text-sm font-semibold leading-none tabular-nums text-[#D1D5DB]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {snapshot.bestScore.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Mobile Hold & Next inline bar */}
            <div className="mb-2 flex w-[min(78vw,calc((100dvh-19.5rem)*0.5))] max-w-[360px] items-center justify-between gap-2 sm:w-[320px] lg:hidden">
              <button
                type="button"
                onClick={holdActivePiece}
                disabled={!isPlaying || !snapshot.canHold}
                className="flex flex-1 items-center justify-between rounded-md border border-[#262B33] bg-[#181B20] px-2.5 py-1 disabled:opacity-50"
                aria-label="블록 보관"
              >
                <span className="text-[11px] text-[#8B929E]">보관</span>
                <div className="-my-2 w-10 scale-75">
                  <PiecePreview type={snapshot.holdPiece} dimmed={!snapshot.canHold} size="sm" />
                </div>
              </button>
              <div className="flex flex-1 items-center justify-between rounded-md border border-[#262B33] bg-[#181B20] px-2.5 py-1">
                <span className="text-[11px] text-[#8B929E]">다음</span>
                <div className="-my-2 w-10 scale-75">
                  <PiecePreview type={snapshot.nextQueue[0] ?? null} size="sm" />
                </div>
              </div>
            </div>

            {/* 10x20 Game Board */}
            <div className="relative w-[min(78vw,calc((100dvh-19.5rem)*0.5))] max-w-[360px] shrink-0 rounded-xl border border-[#282D36] bg-[#16191E] p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)] sm:w-[320px] lg:w-[min(340px,calc((100dvh-11.5rem)*0.5))]">
              <GameBoard snapshot={snapshot} showGhost={showGhost} />

              {/* Floating line-clear toast */}
              {snapshot.lastToast && isPlaying && (
                <div
                  key={snapshot.lastToast.id}
                  className="animate-toast-rise pointer-events-none absolute top-14 left-1/2 z-10 text-center whitespace-nowrap"
                >
                  <div className="text-sm font-semibold tracking-tight text-[#FDE68A] drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
                    {snapshot.lastToast.label}
                  </div>
                  <div
                    className="text-xs font-semibold tabular-nums text-[#F8FAFC] drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    +{snapshot.lastToast.points.toLocaleString()}
                  </div>
                </div>
              )}

              {/* Title Menu Overlay with Login */}
              {isTitle && (
                <div className="absolute inset-1.5 z-20 flex flex-col items-center justify-center rounded-lg bg-[#14171C]/92 px-5 text-center backdrop-blur-[2px]">
                  <h1
                    className="text-3xl font-bold tracking-tight text-[#F8FAFC]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    브릭 쌓기
                  </h1>
                  <p className="mt-2 max-w-[230px] text-xs leading-relaxed text-[#9CA3AF] sm:text-sm">
                    {user
                      ? `${displayName}님, 기록이 계정에 자동 저장됩니다.`
                      : '로그인하면 최고 기록과 게임 결과를 계정에 저장할 수 있습니다.'}
                  </p>

                  <div className="mt-5 w-full max-w-[228px]">
                    <div className="mb-1.5 text-xs text-[#8B929E]">시작 속도</div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#1E2229] p-1">
                      {DIFFICULTY_PRESETS.map((preset) => {
                        const active = selectedStartLevel === preset.startLevel;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setSelectedStartLevel(preset.startLevel)}
                            className={`rounded-md py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                              active
                                ? 'bg-[#2C323D] text-[#F8FAFC]'
                                : 'text-[#8B929E] hover:text-[#D1D5DB]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {!user && authReady && (
                    <div className="mt-4 w-full max-w-[228px]">
                      <button
                        type="button"
                        onClick={handleGoogleLogin}
                        disabled={authBusy}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#F8FAFC] py-2.5 text-sm font-semibold text-[#121417] transition-colors duration-150 hover:bg-[#E5E7EB] disabled:opacity-60 whitespace-nowrap"
                      >
                        <GoogleIcon />
                        <span>{authBusy ? '로그인 중...' : 'Google로 로그인'}</span>
                      </button>

                      <div className="my-2.5 flex items-center gap-2 text-[11px] text-[#6B7280]">
                        <span className="h-px flex-1 bg-[#262B33]" />
                        <span>또는</span>
                        <span className="h-px flex-1 bg-[#262B33]" />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => startGame(selectedStartLevel)}
                    className={`${user || !authReady ? 'mt-5' : ''} w-full max-w-[228px] rounded-lg py-2.5 text-sm font-semibold transition-colors duration-150 active:translate-y-px whitespace-nowrap ${
                      user
                        ? 'bg-[#E5A93C] text-[#121417] hover:bg-[#EEB64E]'
                        : 'border border-[#3A414E] bg-[#1E2229] text-[#F1F3F5] hover:bg-[#272D36]'
                    }`}
                  >
                    {user ? '게임 시작' : '로그인 없이 시작'}
                  </button>

                  {authError && (
                    <p className="mt-3 max-w-[228px] text-xs leading-snug text-[#FCA5A5]">
                      {authError}
                    </p>
                  )}

                  {snapshot.bestScore > 0 && (
                    <p className="mt-4 text-xs text-[#8B929E]">
                      최고 기록{' '}
                      <span
                        className="font-semibold tabular-nums text-[#D1D5DB]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {snapshot.bestScore.toLocaleString()}
                      </span>
                    </p>
                  )}
                </div>
              )}

              {/* Paused Overlay */}
              {isPaused && (
                <div className="absolute inset-1.5 z-20 flex flex-col items-center justify-center rounded-lg bg-[#14171C]/90 px-6 text-center backdrop-blur-[2px]">
                  <h2
                    className="text-2xl font-semibold tracking-tight text-[#F8FAFC]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    일시정지
                  </h2>
                  <p className="mt-2 text-xs text-[#9CA3AF]">
                    현재 점수{' '}
                    <span
                      className="font-semibold tabular-nums text-[#F8FAFC]"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {snapshot.score.toLocaleString()}
                    </span>
                  </p>
                  <div className="mt-5 flex w-full max-w-[200px] flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={togglePause}
                      className="w-full rounded-lg bg-[#E5A93C] py-2.5 text-sm font-semibold text-[#121417] transition-colors duration-150 hover:bg-[#EEB64E] whitespace-nowrap"
                    >
                      계속하기
                    </button>
                    <button
                      type="button"
                      onClick={() => startGame()}
                      className="w-full rounded-lg border border-[#2F3540] bg-[#1E2229] py-2.5 text-sm font-medium text-[#E5E7EB] transition-colors duration-150 hover:bg-[#272C35] whitespace-nowrap"
                    >
                      다시 시작
                    </button>
                  </div>
                </div>
              )}

              {/* Game Over Overlay */}
              {isGameOver && (
                <div className="absolute inset-1.5 z-20 flex flex-col items-center justify-center rounded-lg bg-[#14171C]/92 px-6 text-center backdrop-blur-[2px]">
                  <h2
                    className="text-2xl font-bold tracking-tight text-[#F8FAFC]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    게임 종료
                  </h2>
                  {snapshot.isNewBest && (
                    <p className="mt-1.5 text-xs font-medium text-[#E5A93C]">최고 기록 갱신</p>
                  )}

                  <dl className="mt-5 w-full max-w-[220px] space-y-2.5 border-y border-[#262B33] py-4 text-sm">
                    <div className="flex items-center justify-between">
                      <dt className="text-[#9CA3AF]">점수</dt>
                      <dd
                        className="font-semibold tabular-nums text-[#F8FAFC]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {snapshot.score.toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#9CA3AF]">최고 기록</dt>
                      <dd
                        className="font-semibold tabular-nums text-[#E5A93C]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {snapshot.bestScore.toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#9CA3AF]">제거한 줄</dt>
                      <dd
                        className="font-medium tabular-nums text-[#D1D5DB]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {snapshot.lines}
                      </dd>
                    </div>
                    {snapshot.maxCombo > 1 && (
                      <div className="flex items-center justify-between">
                        <dt className="text-[#9CA3AF]">최대 콤보</dt>
                        <dd
                          className="font-medium tabular-nums text-[#D1D5DB]"
                          style={{ fontFamily: 'var(--font-mono)' }}
                        >
                          {snapshot.maxCombo}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {user ? (
                    <p className="mt-3 text-xs text-[#8B929E]">
                      {saveStatus === 'saving' && '기록을 저장하는 중...'}
                      {saveStatus === 'saved' && '내 계정에 기록이 저장되었습니다.'}
                      {saveStatus === 'error' && '기록 저장에 실패했습니다.'}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGoogleLogin}
                      disabled={authBusy}
                      className="mt-3 flex items-center gap-1.5 text-xs text-[#9CA3AF] underline-offset-4 hover:text-[#F1F3F5] hover:underline"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>로그인해서 기록 저장하기</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => startGame(selectedStartLevel)}
                    className="mt-4 w-full max-w-[220px] rounded-lg bg-[#E5A93C] py-3 text-sm font-semibold text-[#121417] transition-colors duration-150 hover:bg-[#EEB64E] whitespace-nowrap"
                  >
                    다시 하기
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Next Queue & Account Best Scores */}
          <aside className="hidden w-48 shrink-0 flex-col gap-6 pt-1 lg:flex">
            <section>
              <h2 className="mb-3 text-sm font-medium text-[#D1D5DB]">다음 블록</h2>
              <div className="flex flex-col gap-1 rounded-lg border border-[#242830] bg-[#181B20] py-2">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className={idx === 0 ? '' : 'opacity-75'}>
                    <PiecePreview
                      type={snapshot.nextQueue[idx] ?? null}
                      size={idx === 0 ? 'md' : 'sm'}
                    />
                  </div>
                ))}
              </div>
            </section>

            <div className="h-px w-full bg-[#22262D]" />

            <section className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-medium text-[#D1D5DB]">
                  {user ? '내 기록' : '최고 기록'}
                </h2>
                <span
                  className="text-xs tabular-nums text-[#E5A93C]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {snapshot.bestScore.toLocaleString()}
                </span>
              </div>

              {snapshot.combo > 1 && isPlaying && (
                <div className="flex items-baseline justify-between text-xs text-[#E5A93C]">
                  <span>연속 콤보</span>
                  <span
                    className="font-semibold tabular-nums"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {snapshot.combo}
                  </span>
                </div>
              )}

              {user ? (
                topScores.length > 0 ? (
                  <ol className="space-y-2 text-xs">
                    {topScores.slice(0, 5).map((item, idx) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between text-[#9CA3AF]"
                      >
                        <span className="tabular-nums">
                          {idx + 1}. {item.lines}줄
                        </span>
                        <span
                          className="font-medium tabular-nums text-[#E5E7EB]"
                          style={{ fontFamily: 'var(--font-mono)' }}
                        >
                          {item.score.toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs leading-relaxed text-[#6B7280]">
                    게임을 마쳐 첫 기록을 남겨 보세요.
                  </p>
                )
              ) : (
                <p className="text-xs leading-relaxed text-[#6B7280]">
                  로그인하면 점수 기록이 저장됩니다.
                </p>
              )}
            </section>
          </aside>
        </div>

        {/* Ergonomic Touch Controls (visible only on mobile/tablet) */}
        <div className="mt-2.5 grid w-full max-w-[340px] grid-cols-5 gap-2 lg:hidden">
          <button
            type="button"
            onPointerDown={() => startHoldMove(-1)}
            onPointerUp={stopHoldMove}
            onPointerLeave={stopHoldMove}
            onPointerCancel={stopHoldMove}
            disabled={!isPlaying}
            aria-label="왼쪽 이동"
            className="flex h-12 items-center justify-center rounded-lg border border-[#2A2F38] bg-[#1A1E24] text-[#E5E7EB] active:bg-[#272D36] disabled:opacity-40"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onPointerDown={startHoldSoftDrop}
            onPointerUp={stopHoldSoftDrop}
            onPointerLeave={stopHoldSoftDrop}
            onPointerCancel={stopHoldSoftDrop}
            disabled={!isPlaying}
            aria-label="아래로 이동"
            className="flex h-12 items-center justify-center rounded-lg border border-[#2A2F38] bg-[#1A1E24] text-[#E5E7EB] active:bg-[#272D36] disabled:opacity-40"
          >
            <ArrowDown className="h-5 w-5" />
          </button>

          <button
            type="button"
            onPointerDown={() => startHoldMove(1)}
            onPointerUp={stopHoldMove}
            onPointerLeave={stopHoldMove}
            onPointerCancel={stopHoldMove}
            disabled={!isPlaying}
            aria-label="오른쪽 이동"
            className="flex h-12 items-center justify-center rounded-lg border border-[#2A2F38] bg-[#1A1E24] text-[#E5E7EB] active:bg-[#272D36] disabled:opacity-40"
          >
            <ArrowRight className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => rotatePiece(1)}
            disabled={!isPlaying}
            aria-label="블록 회전"
            className="flex h-12 items-center justify-center rounded-lg border border-[#2A2F38] bg-[#1A1E24] text-[#E5E7EB] active:bg-[#272D36] disabled:opacity-40"
          >
            <RotateCw className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={hardDrop}
            disabled={!isPlaying}
            aria-label="즉시 낙하"
            className="flex h-12 items-center justify-center rounded-lg border border-[#E5A93C]/40 bg-[#E5A93C]/15 text-[#E5A93C] active:bg-[#E5A93C]/25 disabled:opacity-40"
          >
            <ChevronsDown className="h-5 w-5" />
          </button>
        </div>

        {/* Subtle mobile hold shortcut row */}
        <div className="mt-1 flex w-full max-w-[340px] justify-end lg:hidden">
          <button
            type="button"
            onClick={holdActivePiece}
            disabled={!isPlaying || !snapshot.canHold}
            className="flex items-center gap-1 px-2 py-1 text-[11px] text-[#8B929E] disabled:opacity-40"
          >
            <Repeat2 className="h-3.5 w-3.5" />
            <span>보관 바꾸기</span>
          </button>
        </div>
      </main>
    </div>
  );
}
