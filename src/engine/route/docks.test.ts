import { describe, expect, it } from 'vitest';
import { canDock, dockHullOf, docksBySystem, type DockPlace } from './docks';

const station = (id: number, systemId: number): DockPlace => ({
  kind: 'station',
  id,
  name: `Station ${id}`,
  systemId,
});

const structure = (id: number, systemId: number, typeId: number): DockPlace => ({
  kind: 'structure',
  id,
  name: `Structure ${id}`,
  systemId,
  typeId,
  source: 'seen',
});

const ASTRAHUS = 35832;
const FORTIZAR = 35833;
const KEEPSTAR = 35834;
const SOTIYO = 35827;
const TATARA = 35836;
const AZBEL = 35826;
const MOREAU_FORTIZAR = 47512;
const PALATINE_KEEPSTAR = 40340;
const ANSIBLEX = 35841;

describe('dockHullOf', () => {
  it('reads no ship, a subcap or a freighter as a hull that docks anywhere', () => {
    expect(dockHullOf(null)).toBe('any');
    expect(dockHullOf(25)).toBe('any');
    expect(dockHullOf(513)).toBe('any');
    expect(dockHullOf(902)).toBe('any');
  });

  it('reads carriers, dreads, FAX and Lancers as capitals, and the Rorqual on its own', () => {
    for (const groupId of [547, 485, 1538, 4594, 5120]) expect(dockHullOf(groupId)).toBe('capital');
    expect(dockHullOf(883)).toBe('rorqual');
  });

  it('reads supercarriers and titans as supercapitals', () => {
    expect(dockHullOf(659)).toBe('supercapital');
    expect(dockHullOf(30)).toBe('supercapital');
  });
});

describe('canDock', () => {
  it('lets every hull but a supercapital dock in an NPC station', () => {
    expect(canDock('any', station(1, 1))).toBe(true);
    expect(canDock('capital', station(1, 1))).toBe(true);
    expect(canDock('rorqual', station(1, 1))).toBe(true);
    expect(canDock('supercapital', station(1, 1))).toBe(false);
  });

  it('docks capitals in a Fortizar, a faction Fortizar, a Keepstar or a Sotiyo, not an Astrahus or Azbel', () => {
    expect(canDock('capital', structure(1, 1, FORTIZAR))).toBe(true);
    expect(canDock('capital', structure(1, 1, MOREAU_FORTIZAR))).toBe(true);
    expect(canDock('capital', structure(1, 1, KEEPSTAR))).toBe(true);
    expect(canDock('capital', structure(1, 1, SOTIYO))).toBe(true);
    expect(canDock('capital', structure(1, 1, ASTRAHUS))).toBe(false);
    expect(canDock('capital', structure(1, 1, AZBEL))).toBe(false);
  });

  it('docks a Rorqual in a Tatara, where other capitals cannot', () => {
    expect(canDock('rorqual', structure(1, 1, TATARA))).toBe(true);
    expect(canDock('capital', structure(1, 1, TATARA))).toBe(false);
  });

  it('docks supercapitals only in a Keepstar', () => {
    expect(canDock('supercapital', structure(1, 1, KEEPSTAR))).toBe(true);
    expect(canDock('supercapital', structure(1, 1, PALATINE_KEEPSTAR))).toBe(true);
    expect(canDock('supercapital', structure(1, 1, FORTIZAR))).toBe(false);
    expect(canDock('supercapital', structure(1, 1, SOTIYO))).toBe(false);
  });

  it('docks any hull that docks anywhere in every Upwell citadel, engineering complex and refinery', () => {
    for (const typeId of [ASTRAHUS, FORTIZAR, KEEPSTAR, SOTIYO, TATARA, AZBEL, 35825, 35835]) {
      expect(canDock('any', structure(1, 1, typeId))).toBe(true);
    }
  });

  it('never counts a structure that takes no ships, such as an Ansiblex', () => {
    expect(canDock('any', structure(1, 1, ANSIBLEX))).toBe(false);
  });
});

describe('docksBySystem', () => {
  it('groups the places a hull can dock in by system, stations first, each place once', () => {
    const places = [
      structure(10, 1, FORTIZAR),
      station(1, 1),
      structure(11, 2, ASTRAHUS),
      station(1, 1),
      structure(12, 3, ANSIBLEX),
    ];
    const capital = docksBySystem(places, 'capital');
    expect([...capital.keys()]).toEqual([1]);
    expect(capital.get(1)?.map((place) => place.id)).toEqual([1, 10]);
    const any = docksBySystem(places, 'any');
    expect([...any.keys()].sort()).toEqual([1, 2]);
  });
});
