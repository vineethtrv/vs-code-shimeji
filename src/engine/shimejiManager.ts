import { PetAction, PlayBounds, ShimejiSnapshot } from '../types';
import { ShimejiInstance } from './shimejiInstance';

/** Manages all active Shimeji instances, their size, bounds, and simulation ticks. */
export class ShimejiManager {
  private pets: ShimejiInstance[] = [];
  private nextId = 1;
  private size: number;
  private bounds: PlayBounds;

  constructor(initialSize = 64, initialBounds: PlayBounds = { width: 900, height: 520 }) {
    this.size = initialSize;
    this.bounds = initialBounds;
  }

  public addPet(characterId: string, size?: number): ShimejiInstance {
    const petSize =
      typeof size === 'number' ? Math.max(20, Math.min(128, size)) : this.size;
    const pet = new ShimejiInstance(
      `shimeji-${this.nextId++}`,
      characterId,
      petSize,
      this.bounds
    );
    this.pets.push(pet);
    return pet;
  }

  public getSavedStates(): Array<{ characterId: string; size: number }> {
    return this.pets.map((p) => ({
      characterId: p.character.id,
      size: p.width,
    }));
  }

  public removeLastPet(): ShimejiInstance | undefined {
    return this.pets.pop();
  }

  public removePetById(id: string): boolean {
    const idx = this.pets.findIndex((p) => p.id === id);
    if (idx === -1) {
      return false;
    }
    this.pets.splice(idx, 1);
    return true;
  }

  public removePetByIndex(index: number): boolean {
    if (index < 0 || index >= this.pets.length) {
      return false;
    }
    this.pets.splice(index, 1);
    return true;
  }

  public clearPets(): void {
    this.pets = [];
  }

  public getCount(): number {
    return this.pets.length;
  }

  public getSize(): number {
    return this.size;
  }

  public setSize(newSize: number): void {
    this.size = Math.max(20, Math.min(128, newSize));
    for (const pet of this.pets) {
      pet.setSize(this.size, this.bounds);
    }
  }

  /** Resize a single pet by ID without affecting other pets. */
  public setPetSize(id: string, newSize: number): boolean {
    const pet = this.getPet(id);
    if (!pet) {
      return false;
    }
    const clamped = Math.max(20, Math.min(128, newSize));
    pet.setSize(clamped, this.bounds);
    return true;
  }

  public getPetIndex(id: string): number {
    return this.pets.findIndex((p) => p.id === id);
  }

  public setPetSizeByIndex(index: number, newSize: number): boolean {
    const pet = this.pets[index];
    if (!pet) {
      return false;
    }
    const clamped = Math.max(20, Math.min(128, newSize));
    pet.setSize(clamped, this.bounds);
    return true;
  }

  public setBounds(bounds: PlayBounds): void {
    if (bounds.width <= 0 || bounds.height <= 0) {
      return;
    }
    this.bounds = bounds;
    for (const pet of this.pets) {
      pet.setSize(this.size, this.bounds);
    }
  }

  public getPet(id: string): ShimejiInstance | undefined {
    return this.pets.find((p) => p.id === id);
  }

  public triggerPetAction(id: string, action: PetAction): boolean {
    const pet = this.getPet(id);
    if (!pet) {
      return false;
    }
    pet.triggerAction(action, this.bounds);
    return true;
  }

  public clonePet(id: string): ShimejiInstance | undefined {
    const source = this.getPet(id);
    if (!source) {
      return undefined;
    }
    return this.addPet(source.character.id);
  }

  public tick(dt: number): void {
    for (const pet of this.pets) {
      pet.tick(dt, this.bounds);
    }
  }

  public getSnapshots(): ShimejiSnapshot[] {
    return this.pets.map((p) => p.toSnapshot(this.bounds));
  }
}
