export interface LeaderboardEntry {
  name: string;
  score: number;
  date: string;
}

export type PowerUpType = 'SHIELD' | 'DOUBLE_SHOT' | 'RAPID_FIRE' | 'REPAIR';

export interface PowerUp {
  id: string;
  x: number;
  y: number;
  type: PowerUpType;
  radius: number;
  speed: number;
}

export interface Player {
  x: number;
  y: number;
  radius: number;
  speed: number;
  hp: number;
  maxHp: number;
  score: number;
  shieldTime: number; // in frames or seconds
  doubleShotTime: number;
  rapidFireTime: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: string;
  isEnemy: boolean;
}

export interface Enemy {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  points: number;
  color: string;
  type: 'crawler' | 'speeder' | 'tank' | 'boss';
  shootCooldown: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
}

export interface RetroStar {
  x: number;
  y: number;
  speed: number;
  size: number;
  color: string;
}
