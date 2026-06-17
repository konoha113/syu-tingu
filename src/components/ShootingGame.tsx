import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  RotateCcw, 
  Volume2, 
  VolumeX, 
  Pause, 
  Award, 
  Shield as ShieldIcon, 
  Zap, 
  Flame, 
  Heart, 
  Gamepad2, 
  Keyboard, 
  Sparkles, 
  ChevronRight,
  RefreshCw,
  Trophy
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { retroAudio } from '../utils/audio';
import { 
  LeaderboardEntry, 
  Player, 
  Projectile, 
  Enemy, 
  PowerUp, 
  Particle, 
  RetroStar, 
  PowerUpType 
} from '../types';

export default function ShootingGame() {
  // Game state
  const [gameState, setGameState] = useState<'START' | 'PLAYING' | 'PAUSED' | 'GAMEOVER'>('START');
  const [score, setScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [autoFire, setAutoFire] = useState<boolean>(true);
  
  // Boss UI states
  const [bossActive, setBossActive] = useState<boolean>(false);
  const [bossHp, setBossHp] = useState<number>(0);
  const [bossMaxHp, setBossMaxHp] = useState<number>(100);
  const [bossWarning, setBossWarning] = useState<boolean>(false);
  
  // Leaderboard
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [playerName, setPlayerName] = useState<string>('');
  const [isNewHighScore, setIsNewHighScore] = useState<boolean>(false);
  const [leaderboardSubmitted, setLeaderboardSubmitted] = useState<boolean>(false);

  // Canvas ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  // High-frequency mutable game references to avoid React state lag & re-render bottlenecks
  const playerRef = useRef<Player>({
    x: 0,
    y: 0,
    radius: 18,
    speed: 6,
    hp: 3,
    maxHp: 3,
    score: 0,
    shieldTime: 0,
    doubleShotTime: 0,
    rapidFireTime: 0
  });

  const keysPressed = useRef<{ [key: string]: boolean }>({});
  const projectilesRef = useRef<Projectile[]>([]);
  const enemiesRef = useRef<Enemy[]>([]);
  const powerUpsRef = useRef<PowerUp[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const starsRef = useRef<RetroStar[]>([]);
  
  const lastShotTime = useRef<number>(0);
  const screenShakeRef = useRef<number>(0);
  const gameFrameRef = useRef<number>(0);
  const spawnCooldownRef = useRef<number>(0);
  const bossActiveRef = useRef<boolean>(false);
  const bossIdRef = useRef<string | null>(null);
  const lastScoreRef = useRef<number>(0);
  
  // Touch / Mouse dragging states for visual controls
  const isDraggingRef = useRef<boolean>(false);
  const mouseTargetRef = useRef<{ x: number; y: number } | null>(null);

  // Retrieve high score and leaderboard on mount
  useEffect(() => {
    const cachedHighScore = localStorage.getItem('shooting_high_score');
    if (cachedHighScore) {
      setHighScore(parseInt(cachedHighScore, 10));
    }

    const cachedLeaderboard = localStorage.getItem('shooting_leaderboard');
    if (cachedLeaderboard) {
      setLeaderboard(JSON.parse(cachedLeaderboard));
    } else {
      // Default leader entries
      const defaultScores: LeaderboardEntry[] = [
        { name: 'GMN', score: 10000, date: '2026-06-01' },
        { name: 'X-WING', score: 7500, date: '2026-06-05' },
        { name: 'ACE', score: 5000, date: '2026-06-09' },
        { name: 'PILOT', score: 2500, date: '2026-06-10' },
        { name: 'ROOKIE', score: 1000, date: '2026-06-10' }
      ];
      localStorage.setItem('shooting_leaderboard', JSON.stringify(defaultScores));
      setLeaderboard(defaultScores);
    }

    // Attempt sound toggle initialization
    setSoundEnabled(retroAudio.isEnabled());
  }, []);

  // Handle keys listener (for window)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent scrolling when playing space game
      if (gameState === 'PLAYING' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
        e.preventDefault();
      }

      keysPressed.current[e.code] = true;

      // Quick pause key (Escape or P)
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (gameState === 'PLAYING') {
          setGameState('PAUSED');
        } else if (gameState === 'PAUSED') {
          setGameState('PLAYING');
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gameState]);

  // Handle canvas resize
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.parentElement?.getBoundingClientRect();
      canvas.width = rect?.width || 600;
      canvas.height = rect?.height || 500;
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    // Spawn stars stars on canvas initiation
    if (starsRef.current.length === 0) {
      const stars: RetroStar[] = [];
      for (let i = 0; i < 80; i++) {
        stars.push({
          x: Math.random() * 800,
          y: Math.random() * 600,
          speed: Math.random() * 2.5 + 0.5,
          size: Math.random() * 2 + 0.5,
          color: `rgba(255, 255, 255, ${Math.random() * 0.7 + 0.3})`
        });
      }
      starsRef.current = stars;
    }

    return () => window.removeEventListener('resize', handleResize);
  }, [gameState]);

  // Main Game Loops
  useEffect(() => {
    if (gameState !== 'PLAYING') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    // Reset loop variables if frame resets (e.g. restart)
    if (gameFrameRef.current === 0) {
      // Re-init player at center bottom
      playerRef.current = {
        x: canvas.width / 2,
        y: canvas.height - 60,
        radius: 18,
        speed: 6,
        hp: 3,
        maxHp: 3,
        score: 0,
        shieldTime: 0,
        doubleShotTime: 0,
        rapidFireTime: 0
      };
      projectilesRef.current = [];
      enemiesRef.current = [];
      powerUpsRef.current = [];
      particlesRef.current = [];
      bossActiveRef.current = false;
      bossIdRef.current = null;
      screenShakeRef.current = 0;
      lastScoreRef.current = 0;
    }

    const gameLoop = () => {
      gameFrameRef.current += 1;
      
      // 1. Process Logic
      updateEngine(canvas);

      // 2. Clear Screen & Draw background (Parallax Space)
      ctx.save();
      
      // Screen shake translation
      if (screenShakeRef.current > 0) {
        const dx = (Math.random() - 0.5) * screenShakeRef.current;
        const dy = (Math.random() - 0.5) * screenShakeRef.current;
        ctx.translate(dx, dy);
        screenShakeRef.current *= 0.9; // Decelerate shake
        if (screenShakeRef.current < 0.2) screenShakeRef.current = 0;
      }

      ctx.fillStyle = '#0a0a14'; // Cool deep obsidian violet
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw background nebula dust effects (Static grids with radial gradients to save cpu)
      drawBackgroundGrid(ctx, canvas);

      // Update and Draw Background Stars
      drawStars(ctx, canvas);

      // Draw Particles
      drawParticles(ctx);

      // Draw Power-ups
      drawPowerUps(ctx);

      // Draw Projectiles
      drawProjectiles(ctx);

      // Draw Enemies
      drawEnemies(ctx);

      // Draw Player Spacecraft
      drawPlayer(ctx);

      ctx.restore();

      // Hook back to requestAnimationFrame
      animationFrameId = requestAnimationFrame(gameLoop);
    };

    animationFrameId = requestAnimationFrame(gameLoop);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [gameState]);

  // Draw cyber-tech grid lines in outer background
  const drawBackgroundGrid = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
    ctx.strokeStyle = 'rgba(74, 85, 104, 0.05)';
    ctx.lineWidth = 1;
    const size = 40;
    for (let x = 0; x < canvas.width; x += size) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += size) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  };

  // Starfield update & rendering
  const drawStars = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
    starsRef.current.forEach(star => {
      // Move downward relative to speed
      star.y += star.speed;
      if (star.y > canvas.height) {
        star.y = 0;
        star.x = Math.random() * canvas.width;
      }
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fill();
    });
  };

  // Particles generator
  const createExplosion = (x: number, y: number, color: string, count: number = 15, isLarge: boolean = false) => {
    const colors = [color, '#ffffff', '#ffed4a', '#ff761a']; // Add fire hues
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * (isLarge ? 6 : 4) + 1;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: Math.random() * (isLarge ? 4 : 2.5) + 0.8,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1.0,
        decay: Math.random() * 0.02 + 0.015
      });
    }
    retroAudio.playExplosion(isLarge);
  };

  // Update Game Logic Loop
  const updateEngine = (canvas: HTMLCanvasElement) => {
    const player = playerRef.current;

    // A. Keep track of powerup timers
    if (player.shieldTime > 0) player.shieldTime--;
    if (player.doubleShotTime > 0) player.doubleShotTime--;
    if (player.rapidFireTime > 0) player.rapidFireTime--;

    // B. Player navigation
    let dx = 0;
    let dy = 0;

    // Support WASD and Arrows
    if (keysPressed.current['ArrowLeft'] || keysPressed.current['KeyA']) dx -= 1;
    if (keysPressed.current['ArrowRight'] || keysPressed.current['KeyD']) dx += 1;
    if (keysPressed.current['ArrowUp'] || keysPressed.current['KeyW']) dy -= 1;
    if (keysPressed.current['ArrowDown'] || keysPressed.current['KeyS']) dy += 1;

    // Mouse/Touch Drag controls (Takes precedence if active)
    if (isDraggingRef.current && mouseTargetRef.current) {
      const target = mouseTargetRef.current;
      const distPercent = 0.15; // Smooth interpolation speed
      player.x += (target.x - player.x) * distPercent;
      player.y += (target.y - player.y) * distPercent;
    } else {
      // Apply clean vector normalization so diagonal movement is not extra fast
      if (dx !== 0 && dy !== 0) {
        const factor = 1 / Math.sqrt(2);
        dx *= factor;
        dy *= factor;
      }
      player.x += dx * player.speed;
      player.y += dy * player.speed;
    }

    // Keep Player inside bounds
    player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x));
    player.y = Math.max(player.radius + 30, Math.min(canvas.height - player.radius, player.y)); // Buffer top margin for HUD

    // C. Fire projectile if autoFire active or Space is down
    const now = Date.now();
    const cooldown = player.rapidFireTime > 0 ? 110 : 220; // Rapid fire halves cooldown
    
    if ((keysPressed.current['Space'] || autoFire) && now - lastShotTime.current >= cooldown) {
      firePlayerLaser();
      lastShotTime.current = now;
    }

    // D. Update existing Projectiles
    const projectiles = projectilesRef.current;
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.x += p.vx;
      p.y += p.vy;

      // Filter out-of-bounds lasers
      if (p.y < -50 || p.y > canvas.height + 50 || p.x < -50 || p.x > canvas.width + 50) {
        projectiles.splice(i, 1);
      }
    }

    // E. Spawn enemies
    spawnCooldownRef.current--;
    if (spawnCooldownRef.current <= 0) {
      spawnEnemySet(canvas);
    }

    // F. Update Enemies
    const enemies = enemiesRef.current;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const enemy = enemies[i];
      enemy.x += enemy.vx;
      enemy.y += enemy.vy;

      // Horizontal sinus wobble for specific crawler/speeder/boss patterns
      if (enemy.type === 'crawler') {
        enemy.x += Math.sin(gameFrameRef.current / 15) * 1.0;
      } else if (enemy.type === 'boss') {
        // Boss moves left & right periodically at top
        enemy.x += Math.cos(gameFrameRef.current / 60) * 1.5;
        // Limit boss limits
        enemy.x = Math.max(enemy.radius + 20, Math.min(canvas.width - enemy.radius - 20, enemy.x));
      }

      // Enemy fires projectile
      enemy.shootCooldown--;
      if (enemy.shootCooldown <= 0) {
        fireEnemyLaser(enemy);
      }

      // Remove enemies far below or dead
      if (enemy.y > canvas.height + enemy.radius * 2) {
        enemies.splice(i, 1);
        continue;
      }
    }

    // G. Update Powerups
    const powerups = powerUpsRef.current;
    for (let i = powerups.length - 1; i >= 0; i--) {
      const pu = powerups[i];
      pu.y += pu.speed;
      
      // Double check collision with player
      const dist = Math.hypot(pu.x - player.x, pu.y - player.y);
      if (dist < player.radius + pu.radius) {
        // Collect Powerup!
        collectPowerup(pu.type);
        powerups.splice(i, 1);
        continue;
      }

      if (pu.y > canvas.height + 50) {
        powerups.splice(i, 1);
      }
    }

    // H. Update Particles
    const particles = particlesRef.current;
    for (let i = particles.length - 1; i >= 0; i--) {
      const pr = particles[i];
      pr.x += pr.vx;
      pr.y += pr.vy;
      pr.alpha -= pr.decay;
      if (pr.alpha <= 0) {
        particles.splice(i, 1);
      }
    }

    // I. Collision Checks: Player lasers vs. Enemies
    for (let pi = projectiles.length - 1; pi >= 0; pi--) {
      const proj = projectiles[pi];
      if (proj.isEnemy) continue; // Skip enemy bullets here

      for (let ei = enemies.length - 1; ei >= 0; ei--) {
        const enemy = enemies[ei];
        const dist = Math.hypot(proj.x - enemy.x, proj.y - enemy.y);
        
        if (dist < proj.radius + enemy.radius) {
          // HIT!
          enemy.hp -= proj.damage;
          
          // Flash impact feedback with a small bunch of particles
          createSmallFlash(proj.x, proj.y, enemy.color);
          
          // Remove bullet
          projectiles.splice(pi, 1);

          // If boss hit, update its React Health Overlay in high resolution
          if (enemy.type === 'boss') {
            setBossHp(Math.max(0, Math.ceil(enemy.hp)));
          }

          // If enemy died
          if (enemy.hp <= 0) {
            handleEnemyDeath(enemy);
            enemies.splice(ei, 1);
          }
          break;
        }
      }
    }

    // J. Collision Checks: Enemy bullet vs. Player Spacecraft
    const playerShieldActive = player.shieldTime > 0;
    for (let pi = projectiles.length - 1; pi >= 0; pi--) {
      const proj = projectiles[pi];
      if (!proj.isEnemy) continue;

      const dist = Math.hypot(proj.x - player.x, proj.y - player.y);
      if (dist < proj.radius + player.radius) {
        // Hit player!
        projectiles.splice(pi, 1);
        
        if (playerShieldActive) {
          // Blocked by shield
          createSmallFlash(player.x, player.y - player.radius, '#60a5fa');
          retroAudio.playPowerUp(); // Short pitch
        } else {
          damagePlayer();
        }
      }
    }

    // K. Collision Checks: Enemy body bump vs. Player Spacecraft
    for (let ei = enemies.length - 1; ei >= 0; ei--) {
      const enemy = enemies[ei];
      const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      
      if (dist < enemy.radius + player.radius) {
        // Direct ship crash
        if (enemy.type !== 'boss') {
          // Regular enemy is vaporized on impact
          createExplosion(enemy.x, enemy.y, enemy.color, 12, false);
          enemies.splice(ei, 1);
        }

        if (playerShieldActive) {
          // Blocked
          createSmallFlash(player.x, player.y, '#60a5fa');
        } else {
          damagePlayer(2); // Double crash damage
        }
      }
    }
  };

  // Launch Player lasers
  const firePlayerLaser = () => {
    const player = playerRef.current;
    const bulletSpeed = -10;
    const bulletRadius = 3;

    if (player.doubleShotTime > 0) {
      // Fire 2 parallel lasers
      projectilesRef.current.push({
        x: player.x - 12,
        y: player.y - 10,
        vx: 0,
        vy: bulletSpeed,
        radius: bulletRadius,
        damage: 1,
        color: '#60a5fa', // Bright neon blue
        isEnemy: false
      });
      projectilesRef.current.push({
        x: player.x + 12,
        y: player.y - 10,
        vx: 0,
        vy: bulletSpeed,
        radius: bulletRadius,
        damage: 1,
        color: '#60a5fa',
        isEnemy: false
      });
    } else {
      // Single central laser
      projectilesRef.current.push({
        x: player.x,
        y: player.y - player.radius,
        vx: 0,
        vy: bulletSpeed,
        radius: 3.5,
        damage: 1.2,
        color: '#3b82f6',
        isEnemy: false
      });
    }

    retroAudio.playLaser();
  };

  // Fire Enemy lasers
  const fireEnemyLaser = (enemy: Enemy) => {
    let shots: { vx: number; vy: number }[] = [];
    let bulletColor = '#fca5a5'; // Soft coral red
    let radius = 3.5;
    let cooldown = 180;

    if (enemy.type === 'crawler') {
      shots.push({ vx: 0, vy: 4.5 });
      cooldown = 120 + Math.random() * 80;
    } else if (enemy.type === 'speeder') {
      shots.push({ vx: (playerRef.current.x - enemy.x) * 0.005, vy: 6 });
      cooldown = 200 + Math.random() * 100;
    } else if (enemy.type === 'tank') {
      // Slow heavy vertical beam
      shots.push({ vx: 0, vy: 3 });
      radius = 5.5;
      bulletColor = '#ef4444'; // Bright red
      cooldown = 150 + Math.random() * 50;
    } else if (enemy.type === 'boss') {
      // 4 different specialized bullet hell shooting routines for the boss!
      const pattern = Math.floor(gameFrameRef.current / 240) % 4;
      bulletColor = enemy.color; // Projectiles match pristine boss thematic colors
      
      if (pattern === 0) {
        // Pattern 0: Heavy Triple-Spread
        shots.push({ vx: -2.0, vy: 4.5 });
        shots.push({ vx: 0, vy: 5.0 });
        shots.push({ vx: 2.0, vy: 4.5 });
        cooldown = 40 + Math.random() * 20;
      } else if (pattern === 1) {
        // Pattern 1: Spiral Hellflower (Incremental radial swirl)
        const totalPetals = 8;
        const baseAngle = (gameFrameRef.current * 0.12) % (Math.PI * 2);
        for (let j = 0; j < totalPetals; j++) {
          const angle = baseAngle + (j * (Math.PI * 2 / totalPetals));
          shots.push({ vx: Math.cos(angle) * 3.5, vy: Math.sin(angle) * 3.5 + 1.5 });
        }
        cooldown = 80; // High effort radial burst
      } else if (pattern === 2) {
        // Pattern 2: Triple Target Sniper Burst
        const dx = playerRef.current.x - enemy.x;
        const dy = playerRef.current.y - enemy.y;
        const distance = Math.hypot(dx, dy);
        const speed = 6.2; // Quick sniper speeds
        const baseVx = (dx / distance) * speed;
        const baseVy = (dy / distance) * speed;

        // Spread slightly wide
        shots.push({ vx: baseVx, vy: baseVy });
        shots.push({ vx: baseVx * 0.9 - 0.5, vy: baseVy * 0.9 });
        shots.push({ vx: baseVx * 0.9 + 0.5, vy: baseVy * 0.9 });
        cooldown = 60 + Math.random() * 15;
      } else {
        // Pattern 3: Fatal Giant Plasma blast
        shots.push({ vx: 0, vy: 3.0 }); // Big center projectile
        radius = 12.0; // Giant plasma ball! 
        cooldown = 110;
        screenShakeRef.current = 5; // Ambient hum
      }
    }

    shots.forEach(s => {
      projectilesRef.current.push({
        x: enemy.x,
        y: enemy.y + enemy.radius,
        vx: s.vx,
        vy: s.vy,
        radius,
        damage: 1,
        color: bulletColor,
        isEnemy: true
      });
    });

    enemy.shootCooldown = cooldown;
    if (enemy.type === 'boss' && Math.random() < 0.25) {
      retroAudio.playEnemyLaser();
    }
  };

  // Enemy Spawn Engine
  const spawnEnemySet = (canvas: HTMLCanvasElement) => {
    // Determine complexity from active score
    const currentScore = playerRef.current.score;
    let spawnRate = Math.max(40, 110 - Math.floor(currentScore / 250) * 6); // Cap spawn speed
    spawnCooldownRef.current = spawnRate + Math.random() * 30;

    // Boss checkpoint! If score exceeds milestones and no boss exists, spawn a Boss!
    const bossMilestone = Math.floor(currentScore / 1500) > Math.floor(lastScoreRef.current / 1500);
    lastScoreRef.current = currentScore;

    if (bossMilestone && currentScore > 0 && !bossActiveRef.current) {
      // Trigger Dramatic WARNING Alert Screen
      setBossWarning(true);
      retroAudio.playBossAlert();
      screenShakeRef.current = 24;

      // Determine boss tier based on milestone levels
      const bossIteration = Math.floor(currentScore / 1500);
      let bossHpVal = 30;
      let bossColorStr = '#a855f7'; // Level 1: Purple
      
      if (bossIteration === 2) {
        bossHpVal = 55;
        bossColorStr = '#f43f5e'; // Level 2: Crimson
      } else if (bossIteration >= 3) {
        bossHpVal = 85;
        bossColorStr = '#f59e0b'; // Level 3+: Golden Sun
      }

      const newBoss: Enemy = {
        id: `boss-${Date.now()}`,
        x: canvas.width / 2,
        y: -120, // Slowly floats down
        vx: 0.3,
        vy: 0.4, // Super slow enter during warning
        radius: 46,
        hp: bossHpVal,
        maxHp: bossHpVal,
        points: 800 + (bossIteration * 200),
        color: bossColorStr,
        type: 'boss',
        shootCooldown: 150 // Cooldown is initially long during entering
      };

      enemiesRef.current.push(newBoss);
      bossActiveRef.current = true;
      bossIdRef.current = newBoss.id;

      // React HUD updates
      setBossActive(true);
      setBossHp(newBoss.hp);
      setBossMaxHp(newBoss.maxHp);

      // Warning ends after 2.8s
      setTimeout(() => {
        setBossWarning(false);
        // Boss triggers combat speed after entrance finished
        const activeBoss = enemiesRef.current.find(e => e.id === newBoss.id);
        if (activeBoss) {
          activeBoss.vy = 0.0; // Stop vertical scroll down, hover top
          activeBoss.shootCooldown = 20; // Fire immediately!
        }
      }, 2800);

      return; // Skip normal spawns
    }

    // Normal Enemy spawns
    if (bossActiveRef.current) return; // Do not spawn basic minions during Active Boss battles

    const rand = Math.random();
    let newEnemy: Enemy;

    const spawnX = Math.random() * (canvas.width - 60) + 30;

    if (rand < 0.5) {
      // Standard Crawler (Steady glide down)
      newEnemy = {
        id: `crawl-${Date.now()}-${Math.random()}`,
        x: spawnX,
        y: -30,
        vx: 0,
        vy: 2 + Math.random() * 1.5,
        radius: 14,
        hp: 1,
        maxHp: 1,
        points: 10,
        color: '#10b981', // Neon Emerald
        type: 'crawler',
        shootCooldown: 50 + Math.random() * 80
      };
    } else if (rand < 0.8) {
      // Speeder (Fast swooper, targets ship)
      newEnemy = {
        id: `speed-${Date.now()}-${Math.random()}`,
        x: spawnX,
        y: -30,
        vx: (Math.random() - 0.5) * 1.3,
        vy: 3.5 + Math.random() * 2,
        radius: 12,
        hp: 1,
        maxHp: 1,
        points: 20,
        color: '#eab308', // Neon Gold Amber
        type: 'speeder',
        shootCooldown: 60 + Math.random() * 90
      };
    } else {
      // Tank (Shielded Heavy spaceship)
      newEnemy = {
        id: `tank-${Date.now()}-${Math.random()}`,
        x: spawnX,
        y: -40,
        vx: 0,
        vy: 1.1 + Math.random() * 0.6,
        radius: 20,
        hp: 4,
        maxHp: 4,
        points: 40,
        color: '#f97316', // Bright Orange
        type: 'tank',
        shootCooldown: 90 + Math.random() * 60
      };
    }

    enemiesRef.current.push(newEnemy);
  };

  // Handle killing enemies
  const handleEnemyDeath = (enemy: Enemy) => {
    // Explosion FX
    createExplosion(enemy.x, enemy.y, enemy.color, enemy.type === 'boss' ? 45 : enemy.type === 'tank' ? 22 : 12, enemy.type === 'boss' || enemy.type === 'tank');

    // Add Score to state
    const bonus = enemy.points;
    playerRef.current.score += bonus;
    setScore(playerRef.current.score);

    // Dynamic camera rumble
    if (enemy.type === 'boss') {
      bossActiveRef.current = false;
      bossIdRef.current = null;
      setBossActive(false);
      screenShakeRef.current = 28; // Huge earthquake wrap
      // Defeating a boss drops multiple powerups!
      spawnRandomPowerup(enemy.x, enemy.y);
      setTimeout(() => spawnRandomPowerup(enemy.x - 30, enemy.y + 20), 100);
      setTimeout(() => spawnRandomPowerup(enemy.x + 30, enemy.y + 20), 200);
    } else if (enemy.type === 'tank') {
      screenShakeRef.current = 6;
      if (Math.random() < 0.45) spawnRandomPowerup(enemy.x, enemy.y);
    } else {
      // Normal minor drops
      if (Math.random() < 0.12) spawnRandomPowerup(enemy.x, enemy.y);
    }
  };

  // Spawn dynamic floating Powerups
  const spawnRandomPowerup = (x: number, y: number) => {
    const types: PowerUpType[] = ['SHIELD', 'DOUBLE_SHOT', 'RAPID_FIRE', 'REPAIR'];
    const selectedType = types[Math.floor(Math.random() * types.length)];
    
    powerUpsRef.current.push({
      id: `pwr-${Date.now()}-${Math.random()}`,
      x,
      y,
      type: selectedType,
      radius: 12,
      speed: 1.5 + Math.random() * 1.0
    });
  };

  // Triggered when collecting a power-up
  const collectPowerup = (type: PowerUpType) => {
    retroAudio.playPowerUp();
    const player = playerRef.current;
    
    if (type === 'SHIELD') {
      player.shieldTime = 480; // ~8 seconds @60fps
    } else if (type === 'DOUBLE_SHOT') {
      player.doubleShotTime = 600; // ~10 seconds
    } else if (type === 'RAPID_FIRE') {
      player.rapidFireTime = 480; // ~8 seconds
    } else if (type === 'REPAIR') {
      player.hp = Math.min(player.maxHp, player.hp + 1);
    }
  };

  // Triggered when player spaceship gets hit
  const damagePlayer = (amount: number = 1) => {
    const player = playerRef.current;
    player.hp -= amount;
    retroAudio.playHurt();
    screenShakeRef.current = 14;

    // Spawn rich fiery impact particles at location
    createExplosion(player.x, player.y, '#f87171', 10, false);

    if (player.hp <= 0) {
      triggerGameOver();
    }
  };

  // Terminate Game and transition
  const triggerGameOver = () => {
    setGameState('GAMEOVER');
    retroAudio.playGameOver();
    
    // Check if score counts for leaderboard
    const currentScore = playerRef.current.score;
    
    // Check if new local overall high score
    if (currentScore > highScore) {
      setHighScore(currentScore);
      localStorage.setItem('shooting_high_score', currentScore.toString());
    }

    // Check if inside top scores
    const isTop10 = leaderboard.length < 10 || currentScore > leaderboard[leaderboard.length - 1]?.score;
    setIsNewHighScore(isTop10);
    setLeaderboardSubmitted(false);
  };

  // Add flashes
  const createSmallFlash = (x: number, y: number, color: string) => {
    for (let i = 0; i < 4; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        radius: Math.random() * 1.5 + 0.5,
        color,
        alpha: 0.8,
        decay: 0.04
      });
    }
  };

  // Begin actual painting of objects on canvas
  const drawPlayer = (ctx: CanvasRenderingContext2D) => {
    const player = playerRef.current;

    ctx.save();
    ctx.translate(player.x, player.y);

    // Draw thruster fire flicker engine
    const flameHeight = 12 + Math.random() * 8;
    const grad = ctx.createLinearGradient(0, 10, 0, 10 + flameHeight);
    grad.addColorStop(0, '#f59e0b'); // Amber
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)'); // Red fade
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, 12 + flameHeight);
    ctx.lineTo(6, 12);
    ctx.closePath();
    ctx.fill();

    // Draw Spaceship Body (Arcade vector aesthetic)
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#60a5fa';

    // Ship nose & cabin
    ctx.fillStyle = '#1e3a8a'; // Darker blue core
    ctx.strokeStyle = '#60a5fa'; // Bright Cyan border
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    ctx.moveTo(0, -18); // Nose tip
    ctx.lineTo(14, 12);  // Right wing bottom
    ctx.lineTo(0, 4);    // Exhaust dip
    ctx.lineTo(-14, 12); // Left wing bottom
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Secondary decors
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(4, 5);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();

    // Drawing Active Orb Shields around spaceship
    if (player.shieldTime > 0) {
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#60a5fa';
      ctx.strokeStyle = `rgba(96, 165, 250, ${0.45 + Math.sin(gameFrameRef.current / 6) * 0.25})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, player.radius + 6, 0, Math.PI * 2);
      ctx.stroke();

      // Shield interior glow texture
      ctx.fillStyle = `rgba(96, 165, 250, 0.08)`;
      ctx.fill();
    }

    ctx.restore();
  };

  const drawProjectiles = (ctx: CanvasRenderingContext2D) => {
    projectilesRef.current.forEach(p => {
      ctx.save();
      ctx.shadowBlur = 8;
      ctx.shadowColor = p.color;
      ctx.fillStyle = p.color;
      
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  };

  const drawEnemies = (ctx: CanvasRenderingContext2D) => {
    enemiesRef.current.forEach(enemy => {
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.shadowBlur = 10;
      ctx.shadowColor = enemy.color;

      if (enemy.type === 'boss') {
        // Draw elegant Giant alien command carrier
        ctx.fillStyle = '#1e1b4b'; // Deep Indigo core
        ctx.strokeStyle = enemy.color;
        ctx.lineWidth = 3;

        // Draw detailed Boss polygon path
        ctx.beginPath();
        ctx.moveTo(0, -32);
        ctx.lineTo(38, -12);
        ctx.lineTo(45, 12);
        ctx.lineTo(20, 24);
        ctx.lineTo(0, 10);
        ctx.lineTo(-20, 24);
        ctx.lineTo(-45, 12);
        ctx.lineTo(-38, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Draw multiple cores/orbs on boss
        ctx.fillStyle = '#fb7185'; // Soft neon core
        ctx.beginPath();
        ctx.arc(-20, -5, 6, 0, Math.PI * 2);
        ctx.arc(20, -5, 6, 0, Math.PI * 2);
        ctx.arc(0, -15, 8, 0, Math.PI * 2);
        ctx.fill();

        // Draw boss health gauge inside the actual canvas above it
        ctx.restore();
        
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(enemy.x - 30, enemy.y - enemy.radius - 12, 60, 5);
        const hpPercent = Math.max(0, enemy.hp / enemy.maxHp);
        ctx.fillStyle = '#f43f5e'; // Crimson Health
        ctx.fillRect(enemy.x - 30, enemy.y - enemy.radius - 12, 60 * hpPercent, 5);
        ctx.restore();
        return;
      }

      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.strokeStyle = enemy.color;
      ctx.lineWidth = 2;

      // Draw distinctive ship structures based on class
      if (enemy.type === 'crawler') {
        // Triassic insect scout
        ctx.beginPath();
        ctx.moveTo(0, 14); // Points forward (downwards)
        ctx.lineTo(12, -10);
        ctx.lineTo(0, -4);
        ctx.lineTo(-12, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glowing center dot
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(0, 1, 3, 0, Math.PI * 2);
        ctx.fill();

      } else if (enemy.type === 'speeder') {
        // Arrowhead interceptor
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.lineTo(9, -8);
        ctx.lineTo(-9, -8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Back-thruster dot
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(0, -5, 3, 0, Math.PI * 2);
        ctx.fill();

      } else if (enemy.type === 'tank') {
        // Hexagonal chunky dreadnought
        ctx.beginPath();
        ctx.moveTo(0, 18);
        ctx.lineTo(18, 5);
        ctx.lineTo(13, -15);
        ctx.lineTo(-13, -15);
        ctx.lineTo(-18, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Extra armor plates outlines
        ctx.strokeStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(-8, -4);
        ctx.lineTo(8, -4);
        ctx.stroke();

        // Health bars for tanks
        ctx.restore();
        ctx.save();
        if (enemy.hp < enemy.maxHp) {
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(enemy.x - 12, enemy.y - enemy.radius - 8, 24, 3);
          ctx.fillStyle = '#fb923c';
          ctx.fillRect(enemy.x - 12, enemy.y - enemy.radius - 8, 24 * (enemy.hp / enemy.maxHp), 3);
        }
        ctx.restore();
        return;
      }

      ctx.restore();
    });
  };

  const drawPowerUps = (ctx: CanvasRenderingContext2D) => {
    powerUpsRef.current.forEach(pu => {
      ctx.save();
      ctx.translate(pu.x, pu.y);
      
      // Determine colors & symbols based on type
      let color = '#38bdf8';
      let letter = 'S';
      
      if (pu.type === 'SHIELD') {
        color = '#3b82f6'; // Bright shield blue
        letter = 'S';
      } else if (pu.type === 'DOUBLE_SHOT') {
        color = '#a855f7'; // Purple dual fire
        letter = 'D';
      } else if (pu.type === 'RAPID_FIRE') {
        color = '#f59e0b'; // Gold quick shot
        letter = 'R';
      } else if (pu.type === 'REPAIR') {
        color = '#ef4444'; // Red heart repair
        letter = 'H';
      }

      // Draw bouncing visual glow circle container
      ctx.shadowBlur = 12;
      ctx.shadowColor = color;
      
      const pulseRadius = pu.radius + Math.sin(gameFrameRef.current / 8) * 2;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      
      ctx.beginPath();
      ctx.arc(0, 0, pulseRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Power-up letter symbol
      ctx.fillStyle = color;
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, 0, 1);

      ctx.restore();
    });
  };

  const drawParticles = (ctx: CanvasRenderingContext2D) => {
    particlesRef.current.forEach(p => {
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  };

  // Setup / reset state game
  const handleStartGame = () => {
    // Initial audio trigger to satisfy browser policies
    retroAudio.toggleSound(soundEnabled);
    retroAudio.playPowerUp();

    setScore(0);
    gameFrameRef.current = 0;
    setBossActive(false);
    setBossWarning(false);
    setGameState('PLAYING');
  };

  // Resume paused game
  const handleResume = () => {
    retroAudio.playPowerUp();
    setGameState('PLAYING');
  };

  // Restart directly
  const handleRestart = () => {
    retroAudio.playPowerUp();
    setScore(0);
    gameFrameRef.current = 0;
    setBossActive(false);
    setBossWarning(false);
    setGameState('PLAYING');
  };

  // Exit back to menu
  const handleToMenu = () => {
    retroAudio.playPowerUp();
    setBossActive(false);
    setBossWarning(false);
    setGameState('START');
  };

  // Toggle synthesized audio volume option
  const toggleSoundState = () => {
    const nextVal = retroAudio.toggleSound();
    setSoundEnabled(nextVal);
  };

  // Submit modern retro leaderboard record
  const handleLeaderboardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) return;

    const formattedName = playerName.trim().substring(0, 8).toUpperCase();
    
    const newEntry: LeaderboardEntry = {
      name: formattedName,
      score: playerRef.current.score,
      date: new Date().toISOString().split('T')[0]
    };

    const updatedLeaderboard = [...leaderboard, newEntry]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10); // Keep top 10

    setLeaderboard(updatedLeaderboard);
    localStorage.setItem('shooting_leaderboard', JSON.stringify(updatedLeaderboard));
    setLeaderboardSubmitted(true);
    setPlayerName('');
  };

  // Visual touch control helper vectors for canvas dragged events
  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (gameState !== 'PLAYING') return;
    isDraggingRef.current = true;
    updateMousePosition(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleCanvasTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    updateMousePosition(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleCanvasTouchEnd = () => {
    isDraggingRef.current = false;
    mouseTargetRef.current = null;
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (gameState !== 'PLAYING') return;
    isDraggingRef.current = true;
    updateMousePosition(e.clientX, e.clientY);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    updateMousePosition(e.clientX, e.clientY);
  };

  const handleCanvasMouseUp = () => {
    isDraggingRef.current = false;
    mouseTargetRef.current = null;
  };

  const updateMousePosition = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    // Translate client coordinates relative to scaled canvas width/height inside DOM
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    mouseTargetRef.current = { x, y };
  };

  return (
    <div id="retro_arcade_container" className="flex flex-col items-center justify-center p-3 md:p-6 w-full lg:max-w-6xl mx-auto text-slate-100 font-sans select-none">
      
      {/* Top Banner Branding row */}
      <header className="w-full flex items-center justify-between mb-2 pb-2 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Gamepad2 className="w-6 h-6 text-sky-400 animate-pulse" />
          <h1 className="text-xl font-bold tracking-wider bg-gradient-to-r from-sky-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
            SPACE SHIFT
          </h1>
        </div>
        
        {/* Global Controls HUD buttons */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-900 border border-slate-800 rounded text-xs text-slate-400 font-mono">
            <Trophy className="w-3.5 h-3.5 text-yellow-400" />
            <span>HIGH: {highScore}</span>
          </div>

          <button
            onClick={toggleSoundState}
            className="p-1 px-2.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:border-slate-700 rounded text-slate-400 hover:text-slate-200 transition-colors cursor-pointer flex items-center gap-1 text-xs font-mono"
            title="音声を切り替え"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>ON</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                <span>OFF</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Layout containing Canvas stage and Right Leaderboard card */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 w-full h-[580px] min-h-[480px]">
        
        {/* Game Stage Panel */}
        <div className="lg:col-span-3 flex flex-col relative bg-slate-950 border border-slate-800 shadow-2xl shadow-indigo-950/20 rounded-xl overflow-hidden group">
          
          {/* Active Hud overlay when playing */}
          {gameState === 'PLAYING' && (
            <div className="absolute top-0 left-0 right-0 p-3 bg-gradient-to-b from-slate-950/80 to-transparent flex items-center justify-between z-10 pointer-events-none">
              
              {/* Health and Multipliers badge */}
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1">
                  {Array.from({ length: playerRef.current.maxHp }).map((_, i) => (
                    <motion.div 
                      key={i}
                      initial={{ scale: 0.8 }}
                      animate={{ scale: 1 }}
                      className="transition-all"
                    >
                      <Heart 
                        className={`w-5 h-5 ${
                          i < playerRef.current.hp 
                            ? 'text-red-500 fill-red-500/80 drop-shadow-[0_0_8px_rgba(239,68,68,0.5)]' 
                            : 'text-slate-700 fill-transparent'
                        }`} 
                      />
                    </motion.div>
                  ))}
                </div>

                {/* Score badge counters */}
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-mono">Score</span>
                  <span className="text-lg font-bold font-mono text-cyan-400 leading-none">{score}</span>
                </div>
              </div>

              {/* Current Active Power-ups widget overlay */}
              <div className="flex items-center gap-2">
                {playerRef.current.shieldTime > 0 && (
                  <div className="flex items-center gap-1 px-1.5 py-0.5 bg-blue-950/80 border border-blue-500/50 rounded text-[10px] text-blue-300 font-mono animate-pulse">
                    <ShieldIcon className="w-3 h-3 text-blue-400" />
                    <span>SHIELD</span>
                  </div>
                )}
                {playerRef.current.doubleShotTime > 0 && (
                  <div className="flex items-center gap-1 px-1.5 py-0.5 bg-purple-950/80 border border-purple-500/50 rounded text-[10px] text-purple-300 font-mono animate-pulse">
                    <Flame className="w-3 h-3 text-purple-400" />
                    <span>DUAL</span>
                  </div>
                )}
                {playerRef.current.rapidFireTime > 0 && (
                  <div className="flex items-center gap-1 px-1.5 py-0.5 bg-amber-950/80 border border-amber-500/50 rounded text-[10px] text-amber-300 font-mono animate-pulse">
                    <Zap className="w-3 h-3 text-amber-400" />
                    <span>RAPID</span>
                  </div>
                )}
                
                {/* Auto Fire indicator indicator */}
                <button
                  onClick={() => setAutoFire(!autoFire)}
                  className="pointer-events-auto px-2 py-0.5 bg-slate-900 hover:bg-slate-800 border border-slate-700/80 rounded text-[10px] text-slate-300 transition-colors font-mono cursor-pointer flex items-center gap-1"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${autoFire ? 'bg-emerald-400' : 'bg-slate-500'}`}></span>
                  <span>AUTO FIRE</span>
                </button>

                {/* Small Pause Pause Action */}
                <button
                  onClick={() => setGameState('PAUSED')}
                  className="pointer-events-auto p-1 bg-slate-900 border border-slate-800 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                </button>
              </div>

            </div>
          )}

          {/* Epic Boss Approaching Warning Banner */}
          {gameState === 'PLAYING' && bossWarning && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 0.4, 1, 0.4, 1] }}
              transition={{ duration: 2.7 }}
              className="absolute inset-0 bg-red-950/30 pointer-events-none flex flex-col items-center justify-center z-20 select-none"
            >
              <div className="bg-slate-950/95 border border-red-500/40 p-5 md:p-6 rounded-xl shadow-[0_0_50px_rgba(239,68,68,0.25)] flex flex-col items-center justify-center text-center max-w-sm gap-2.5 backdrop-blur-md">
                <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center border border-red-500/60 mb-0.5">
                  <Flame className="w-6 h-6 text-red-500 animate-pulse" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-red-500 text-[10px] md:text-xs tracking-[0.25em] font-mono font-bold block animate-pulse">
                    ⚡️ WARNING ⚡️
                  </span>
                  <h2 className="text-lg md:text-xl font-black text-white tracking-wider uppercase font-mono">
                    大型主力艦急襲！
                  </h2>
                </div>
                <p className="text-red-400 text-[9px] md:text-[10px] leading-relaxed">
                  高出力熱波と分裂弾幕の反応あり。<br />
                  シールドを維持し、全方位攻撃に備えよ！
                </p>
              </div>
            </motion.div>
          )}

          {/* Glistening Boss Health Overlay Indicator */}
          {gameState === 'PLAYING' && bossActive && (
            <motion.div 
              initial={{ opacity: 0, y: -25 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -25 }}
              className="absolute top-15 left-1/2 transform -translate-x-1/2 w-[85%] md:w-[60%] bg-slate-950/90 border border-slate-800/80 rounded-lg p-2 flex flex-col gap-1 items-center z-20 backdrop-blur-sm shadow-[0_10px_30px_rgba(0,0,0,0.6)]"
            >
              <div className="flex justify-between w-full text-[9px] md:text-[10px] font-mono px-1 select-none">
                <span className="text-red-400 font-extrabold tracking-widest flex items-center gap-1">
                  <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                  {score >= 4500 ? "⚠️ ALIEN OVERLORD: CHAOS" : score >= 3000 ? "⚠️ COMMANDER: CRIMSON" : "⚠️ DESTROYER: OMEGA"}
                </span>
                <span className="text-slate-400 font-semibold">{bossHp} / {bossMaxHp} HP</span>
              </div>
              <div className="w-full bg-slate-900 border border-slate-800 rounded-full h-1.5 overflow-hidden flex shadow-inner">
                <motion.div 
                  initial={{ width: '100%' }}
                  animate={{ width: `${Math.min(100, Math.max(0, (bossHp / bossMaxHp) * 100))}%` }}
                  transition={{ duration: 0.1 }}
                  className="h-full bg-gradient-to-r from-red-600 via-purple-500 to-indigo-500 rounded-full"
                />
              </div>
            </motion.div>
          )}

          {/* Interactive Screen Game Canvas */}
          <canvas
            ref={canvasRef}
            className="w-full h-full flex-grow object-cover cursor-crosshair block bg-slate-950"
            onTouchStart={handleCanvasTouchStart}
            onTouchMove={handleCanvasTouchMove}
            onTouchEnd={handleCanvasTouchEnd}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
          />

          {/* Canvas Screens overlays (Start, Paused, Gameover) using Framer Motion */}
          <AnimatePresence mode="wait">
            
            {/* Start Overlay display panel */}
            {gameState === 'START' && (
              <motion.div 
                key="start"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center z-20 backdrop-blur-sm"
              >
                <div className="max-w-md flex flex-col items-center gap-3">
                  <motion.div 
                    animate={{ y: [0, -6, 0] }}
                    transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
                    className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-sky-500 via-indigo-500 to-purple-600 p-0.5 shadow-2xl shadow-indigo-500/20 flex items-center justify-center"
                  >
                    <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                      <Gamepad2 className="w-10 h-10 text-sky-400" />
                    </div>
                  </motion.div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-mono tracking-widest text-sky-400 uppercase font-semibold">
                      Retro Arcade Space Shooter
                    </span>
                    <h2 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-indigo-100 to-slate-400 bg-clip-text text-transparent">
                      宇宙シューティング
                    </h2>
                  </div>

                  <p className="text-slate-400 text-xs leading-relaxed">
                    押し寄せるエイリアン艦隊を撃破して最高スコアを目指せ！様々なパワーアップアイテムを駆使してボスを攻略しましょう。
                  </p>

                  {/* Controller Instructions panel */}
                  <div className="w-full grid grid-cols-2 gap-3 p-3 bg-slate-900/60 border border-slate-800 rounded-lg text-slate-400 text-xs">
                    <div className="flex flex-col items-center gap-1 border-r border-slate-800">
                      <Keyboard className="w-4 h-4 text-sky-400" />
                      <span className="font-semibold text-slate-300">キーボード操作</span>
                      <span className="font-mono text-[10px]">十字キー / WASD : 移動</span>
                      <span className="font-mono text-[10px]">スペースキー : ショット</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <Sparkles className="w-4 h-4 text-indigo-400" />
                      <span className="font-semibold text-slate-300">マウス・タップ</span>
                      <span className="font-mono text-[10px] text-center">画面をドラッグ・スライドで自機が追従します</span>
                    </div>
                  </div>

                  <button
                    onClick={handleStartGame}
                    className="w-full max-w-sm mt-3 py-3 px-6 bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-bold rounded-lg shadow-lg shadow-sky-500/10 cursor-pointer flex items-center justify-center gap-2 group transition-all duration-200 transform hover:scale-[1.02]"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>ゲームを開始する</span>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* Paused Overlay display panel */}
            {gameState === 'PAUSED' && (
              <motion.div 
                key="paused"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center p-6 text-center z-20 backdrop-blur-sm"
              >
                <div className="bg-slate-900/90 border border-slate-800 p-8 rounded-xl max-w-sm w-full space-y-6">
                  <div className="space-y-1">
                    <h3 className="text-2xl font-bold text-slate-100">一時停止中</h3>
                    <p className="text-slate-500 text-xs">ゲームは一時停止されています</p>
                  </div>

                  {/* Quick summary status */}
                  <div className="p-3 bg-slate-950 rounded-lg border border-slate-800/80 font-mono text-xs text-left space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">CURRENT SCORE:</span>
                      <span className="text-cyan-400 font-bold">{score}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">HI SCORE:</span>
                      <span className="text-yellow-400 font-bold">{highScore}</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      onClick={handleResume}
                      className="w-full py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded transition-colors text-sm cursor-pointer"
                    >
                      ゲームを再開
                    </button>
                    <button
                      onClick={handleRestart}
                      className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded transition-colors border border-slate-700 text-sm cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>最初からやり直す</span>
                    </button>
                    <button
                      onClick={handleToMenu}
                      className="w-full py-2 text-slate-500 hover:text-slate-400 text-xs transition-colors cursor-pointer"
                    >
                      メインメニューに戻る
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Game over Screen Panel */}
            {gameState === 'GAMEOVER' && (
              <motion.div 
                key="gameover"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-4 text-center z-20 overflow-y-auto"
              >
                <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl max-w-md w-full space-y-5 my-auto">
                  <div className="space-y-1">
                    <span className="text-rose-500 text-[10px] tracking-widest font-mono uppercase font-bold">
                      Mission Failed
                    </span>
                    <h3 className="text-2xl font-extrabold text-slate-100">ゲームオーバー</h3>
                  </div>

                  {/* Main Score board results */}
                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-3">
                    <div className="flex flex-col items-center">
                      <span className="text-xs text-slate-500 font-mono uppercase">FINAL SCORE</span>
                      <span className="text-3xl font-extrabold font-mono text-rose-400">{score}</span>
                    </div>

                    {isNewHighScore && !leaderboardSubmitted && (
                      <div className="p-2.5 bg-indigo-950/60 border border-indigo-500/30 rounded-md">
                        <span className="text-xs text-indigo-300 font-semibold block mb-2">
                          🎉 おめでとうございます！トップスコアにランクイン！
                        </span>
                        <form onSubmit={handleLeaderboardSubmit} className="flex gap-2">
                          <input
                            type="text"
                            value={playerName}
                            onChange={(e) => setPlayerName(e.target.value)}
                            placeholder="パイロット名 (最大8文字)"
                            maxLength={8}
                            className="bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 flex-grow focus:outline-none focus:border-indigo-500 transition-colors"
                            required
                          />
                          <button
                            type="submit"
                            className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer"
                          >
                            登録
                          </button>
                        </form>
                      </div>
                    )}

                    {leaderboardSubmitted && (
                      <p className="text-emerald-400 text-xs font-semibold animate-pulse">
                        リーダーボードに正常に記録されました！
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      onClick={handleRestart}
                      className="w-full py-3 bg-gradient-to-r from-rose-600 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-2 shadow-lg shadow-rose-500/10 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4 animate-spin-hover" />
                      <span>もう一度プレイする</span>
                    </button>
                    <button
                      onClick={handleToMenu}
                      className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-sm transition-colors cursor-pointer"
                    >
                      メインメニューに戻る
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

          </AnimatePresence>

          {/* Touch-drag instruction bar (bottom edge of grid) */}
          <div className="absolute bottom-2 left-2 right-2 flex justify-between pointer-events-none items-center z-10 text-[9px] font-mono text-slate-500 select-none">
            <span>DRAG / SWIPE WORKABLE DIRECT</span>
            <span>PRESS ESCAPE FOR PAUSE</span>
          </div>

        </div>

        {/* Right side scoreboard list widget card */}
        <aside className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between max-h-full">
          
          <div className="space-y-4">
            {/* Header */}
            <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
              <Award className="w-5 h-5 text-amber-500" />
              <h3 className="text-sm font-bold tracking-wider text-slate-200">
                リーダーボード (TOP 10)
              </h3>
            </div>

            {/* Score rankings list */}
            <div className="space-y-1.5 overflow-y-auto max-h-[380px] pr-1 scrollbar-thin">
              {leaderboard.length === 0 ? (
                <p className="text-slate-500 text-xs italic text-center py-4">表示できるスコアがありません。</p>
              ) : (
                leaderboard.map((entry, index) => {
                  const isTopRank = index < 3;
                  const rankColors = ['from-amber-400 to-yellow-600', 'from-slate-300 to-slate-400', 'from-amber-600 to-amber-800'];
                  
                  return (
                    <div 
                      key={index} 
                      className="flex items-center justify-between p-2 rounded-lg bg-slate-950/60 border border-slate-800 hover:border-slate-700/80 transition-all text-xs font-mono group"
                    >
                      <div className="flex items-center gap-2">
                        {isTopRank ? (
                          <div className={`w-5 h-5 rounded-md bg-gradient-to-br ${rankColors[index]} text-[10px] text-slate-950 font-bold flex items-center justify-center`}>
                            {index + 1}
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded bg-slate-900 border border-slate-800 text-[9px] text-slate-500 flex items-center justify-center">
                            {index + 1}
                          </div>
                        )}
                        <span className={`font-semibold ${isTopRank ? 'text-slate-200' : 'text-slate-400'}`}>
                          {entry.name}
                        </span>
                      </div>

                      <div className="flex flex-col items-end">
                        <span className={`font-bold font-mono ${isTopRank ? 'text-cyan-400' : 'text-slate-300'}`}>
                          {entry.score}
                        </span>
                        <span className="text-[8px] text-slate-600 group-hover:text-slate-500 transition-colors">
                          {entry.date}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Quick tips footer on side card */}
          <div className="p-2.5 bg-slate-950/50 border border-slate-800/80 rounded-lg text-[10px] text-slate-500 leading-normal space-y-1 mt-4">
            <span className="font-semibold text-slate-400 block pb-0.5">💡 ゲーム攻略のヒント:</span>
            <p>• <span className="text-blue-400">青いS</span>はシールド！ぶつかっても一度耐えられます。</p>
            <p>• <span className="text-purple-400">紫のD</span>でダブルショット！弾数が2倍になります。</p>
            <p>• 赤い敵や大型艦は耐久値が高いので、距離に気をつけて引き撃ちしましょう！</p>
          </div>

        </aside>

      </div>
    </div>
  );
}
