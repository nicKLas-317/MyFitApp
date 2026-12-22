import { describe, expect, it } from 'vitest';
import type { Exercise } from '../../domain/types';
import { DEFAULT_CARDIO_MACHINES } from '../../cardio/model';
import { DEFAULT_VARIANT_CONFIG } from '../../engine';
import { displayName, indexVariants } from '../../library/catalog';
import { SEED_EXERCISES } from '../../library/seed';
import { finishSession, recordRemainingSets, type VariantContext } from '../../session/ops';
import { matchExercise } from '../../transfer/match';
import { buildBackup, parseJsonImport } from '../../transfer/backup';
import { startFromPlan } from '../model';
import { doneCount, finalizeProgram, programErrors, programSessionDone, programVariantIds, replaceProgram, sanitizeProgram } from '../program';
import { draftBlockers, programDraft, updateDraftItem, updateDraftSession, type ProgramDraftCardio, type ProgramDraftExercise } from '../programDraft';
import { PROGRAM_EXAMPLE } from '../programExample';
import { parseProgram, programBody } from '../programParse';

const LIB: Exercise[] = [...SEED_EXERCISES];
const refs = indexVariants(LIB);
const name = (id: string | null) => (id ? displayName(refs.get(id)) : null);
const at = (h: number, m = 0) => new Date(2026, 11, 22, h, m).getTime();
let n = 0;
const newId = () => `id-${++n}`;

describe('Programme de la semaine : lecture du texte (version 1.64.0)', () => {
  it('368. Huit séances dans l’ordre, lieu, titre, note, « pas le lendemain » ; exercices, séries, cardio ; tolérant à la mise en forme', () => {
    const p = parseProgram(PROGRAM_EXAMPLE);
    expect(p.title).toBe('semaine du 21 déc.');
    expect(p.ignored).toEqual([]);
    expect(p.sessions.map((s) => [s.location, s.title])).toEqual([
      ['salle', 'Dos, épaules, biceps'],
      ['maison', 'Abdos, pectoraux'],
      ['salle', 'Pectoraux, triceps, épaules'],
      ['maison', 'Abdos, biceps'],
      ['salle', 'Jambes'],
      ['maison', 'Abdos, triceps'],
      ['maison', 'Abdos, dos'],
      ['maison', 'Abdos, lombaires'],
    ]);
    expect(p.sessions[2]!.note).toBe('si 1 h dispo, 10 min de vélo elliptique en plus');
    expect(p.sessions[4]!.notAfter).toEqual(['badminton']);
    expect(p.sessions[0]!.lines.map((l) => l.kind)).toEqual(['exercise', 'exercise', 'exercise', 'exercise', 'exercise', 'cardio']);
    expect(p.sessions[0]!.lines[1]).toMatchObject({ kind: 'exercise', name: 'Tirage vertical — Prise serrée', sets: null });
    expect(p.sessions[0]!.lines[5]).toMatchObject({ kind: 'cardio', minutes: 10, line: 'Tapis de marche 10 min moyenne' });
    // Aucune série réduite dans l'exemple (règle de composition, version 1.66.0).
    expect(p.sessions[3]!.lines[1]).toMatchObject({ kind: 'exercise', name: 'Curl biceps haltères', sets: null, setsInvalid: false });
    expect(p.sessions.flatMap((s) => s.lines).every((l) => l.kind !== 'exercise' || l.sets === null)).toBe(true);

    // Mise en forme perdue au copier (appli Claude sur le téléphone) : ni tirets ni titres ; majuscules, accents, séparateurs.
    const rendered = `Voici ton programme !

**SÉANCE 1 · Salle · Dos**
Pas le lendemain du badminton.
Tirage vertical – Prise serrée
• Curl marteau (2 séries)
## seance 2 - maison - abdos
note: courte
1. Crunch au sol
2) Planche · 0 série
Tapis 12 min 1,2 km
salle | Jambes
Leg curl`;
    const r = parseProgram(rendered);
    expect(r.ignored).toEqual(['Voici ton programme !']);
    expect(r.sessions.map((s) => [s.location, s.title, s.note, s.notAfter])).toEqual([
      ['salle', 'Dos', null, ['badminton']],
      ['maison', 'abdos', 'courte', []],
      ['salle', 'Jambes', null, []],
    ]);
    expect(r.sessions[0]!.lines).toMatchObject([
      { kind: 'exercise', name: 'Tirage vertical – Prise serrée', sets: null },
      { kind: 'exercise', name: 'Curl marteau', sets: 2 },
    ]);
    expect(r.sessions[1]!.lines).toMatchObject([
      { kind: 'exercise', name: 'Crunch au sol' },
      { kind: 'exercise', name: 'Planche', sets: null, setsInvalid: true },
      { kind: 'cardio', minutes: 12, distanceKm: 1.2 },
    ]);

    // Bloc de code : seul son contenu est lu (le texte autour, l'introduction et la conclusion de Claude, est ignoré).
    const fenced = `Bien sûr, voici :\n\n\`\`\`\nSÉANCE 1 · Maison · Abdos\n- Planche\n\`\`\`\n\nBonne semaine !`;
    expect(programBody(fenced).trim()).toBe('SÉANCE 1 · Maison · Abdos\n- Planche');
    expect(parseProgram(fenced).sessions[0]!.lines).toHaveLength(1);
    // Lieu absent ou inconnu : à choisir.
    expect(parseProgram('SÉANCE 1 · Piscine · Nage\n- Planche').sessions[0]).toMatchObject({ location: null, title: 'Piscine · Nage' });
    expect(parseProgram('Rien ici').sessions).toEqual([]);
  });
});

describe('Programme de la semaine : aperçu et enregistrement (version 1.64.0)', () => {
  it('369. Noms reconnus, inconnus (le plus proche proposé), hésitants ; cardio ; rien d’enregistré avant validation ; programme, synonymes, faite, sauvegarde, remplacé', () => {
    // L'exemple : tout est reconnu, rien à vérifier.
    const draft = programDraft(PROGRAM_EXAMPLE, LIB, DEFAULT_CARDIO_MACHINES);
    expect(draftBlockers(draft)).toBe(0);
    const ex = draft.sessions.flatMap((s) => s.items).filter((i): i is ProgramDraftExercise => i.kind === 'exercise');
    expect(ex.every((i) => i.check === null && i.variantId !== null)).toBe(true);
    expect(ex.map((i) => name(i.variantId))).toContain('Oiseau — Machine');
    const cardio = draft.sessions.flatMap((s) => s.items).filter((i): i is ProgramDraftCardio => i.kind === 'cardio');
    expect(cardio.map((c) => [c.machine?.id, c.incline, c.minutes])).toEqual([
      ['tapis', 'moyenne', 10],
      ['elliptique', 'neutre', 10],
      ['tapis', 'haute', 10],
    ]);

    // Variations et erreurs.
    const text = `SÉANCE 1 · Salle · Test
- tirage vertical prise large
- Tirage poitrine prise neutre
- Élévations latérales
- Hip thrust
- Pec deck
- pec deck
- Stepper 15 min
- Tapis incliné 20 min
SÉANCE 2 · Dos
- Rowing haltère`;
    let d = programDraft(text, LIB, DEFAULT_CARDIO_MACHINES);
    const items = d.sessions[0]!.items;
    const exercise = (i: number) => items[i] as ProgramDraftExercise;
    // Une prise écrite dans le nom désigne la variante, sans rien demander.
    expect(name(exercise(0).variantId)).toBe('Tirage vertical — Prise très large');
    // Inconnu : à vérifier, une proposition toujours faite.
    expect(exercise(1).variantId).toBeNull();
    expect(exercise(1).check).not.toBeNull();
    expect(exercise(1).proposal).not.toBeNull();
    // Hésite entre les deux élévations latérales : à choisir.
    expect(exercise(2).check).toEqual({ kind: 'ambiguous' });
    expect([exercise(2).proposal, ...exercise(2).candidates].map(name)).toEqual(expect.arrayContaining(['Élévations latérales haltères', 'Élévations latérales machine']));
    // Absent de la bibliothèque (choix de l'utilisateur) : le plus proche proposé, jamais créé.
    expect(exercise(3).check).not.toBeNull();
    expect(exercise(3).variantId).toBeNull();
    expect(exercise(3).proposal).not.toBeNull();
    // Machine inconnue, inclinaison sans niveau : à choisir.
    expect((items[6] as ProgramDraftCardio).machine).toBeNull();
    expect((items[7] as ProgramDraftCardio)).toMatchObject({ incline: null, minutes: 20 });
    expect(d.sessions[1]!.location).toBeNull();
    // 1 inconnu + 1 hésitant + 1 inconnu + machine + inclinaison + lieu.
    expect(draftBlockers(d)).toBe(6);

    // Corrigé dans l'aperçu : proposition prise (mémorisée comme synonyme), autre choix, retrait, machine, niveau, lieu.
    d = updateDraftItem(d, 's1', exercise(1).key, { variantId: exercise(1).proposal, confirmed: true });
    d = updateDraftItem(d, 's1', exercise(2).key, { variantId: 'elevations-laterales', confirmed: true });
    d = updateDraftItem(d, 's1', exercise(3).key, { removed: true });
    d = updateDraftItem(d, 's1', items[6]!.key, { machine: DEFAULT_CARDIO_MACHINES.find((m) => m.id === 'velo')! });
    d = updateDraftItem(d, 's1', items[7]!.key, { incline: 'haute' });
    d = updateDraftSession(d, 's2', { location: 'maison' });
    expect(draftBlockers(d)).toBe(0);
    n = 0;
    const { program, exercises } = finalizeProgram(d, LIB, at(9), newId);
    expect(programErrors(program)).toEqual([]);
    expect(sanitizeProgram(structuredClone(program))).toEqual(program);
    const s1 = program.sessions[0]!;
    // Le pec deck en double est gardé une fois ; l'exercice retiré n'y est pas.
    expect(s1.items.filter((i) => i.kind === 'exercise').map((i) => (i.kind === 'exercise' ? i.variantId : ''))).toEqual([
      exercise(0).variantId, exercise(1).proposal, 'elevations-laterales', 'pec-deck',
    ]);
    expect(s1.items.filter((i) => i.kind === 'cardio').map((i) => (i.kind === 'cardio' ? [i.block.machineId, i.block.incline, i.block.minutes] : []))).toEqual([
      ['velo', undefined, 15],
      ['tapis', 'haute', 20],
    ]);
    expect(s1.pasted).toEqual(s1.items);
    expect(program.sessions[1]).toMatchObject({ location: 'maison', title: 'Dos' });
    // Synonymes appris : « Élévations latérales » désigne désormais les haltères ; la proposition prise aussi.
    expect(exercises.map((e) => e.id).sort()).toEqual([refs.get(exercise(1).proposal!)!.exercise.id, 'elevations-laterales'].sort());
    expect(matchExercise('Élévations latérales', exercises.concat(LIB.filter((e) => !exercises.some((x) => x.id === e.id)))).confidence).toBe('learned');

    // L'exemple enregistré : 8 séances, séries du programme, « pas le lendemain », note, lieu.
    const example = finalizeProgram(draft, LIB, at(9), newId).program;
    expect(example.sessions).toHaveLength(8);
    expect(example.title).toBe('semaine du 21 déc.');
    expect(example.sessions[3]!.items[1]).toEqual({ kind: 'exercise', variantId: 'curl-biceps-halteres' });
    expect(example.sessions[4]).toMatchObject({ title: 'Jambes', notAfter: ['badminton'] });
    expect(example.sessions[4]).not.toHaveProperty('location');
    expect(example.sessions[1]).toMatchObject({ location: 'maison' });
    expect(programVariantIds(example)).toContain('curl-pupitre');
    expect(programErrors({ ...example, sessions: [{ ...example.sessions[0]!, title: '' }] })).toEqual(['program.sessions[0].title invalide.']);
    expect(programErrors({ ...example, sessions: [{ ...example.sessions[0]!, items: [{ kind: 'exercise', variantId: 'pec-deck', sets: 0 }] }] })).toEqual(['program.sessions[0].items[0].sets invalide.']);

    // Démarrée : séries du programme ; terminée avec une série : faite.
    const ps = { ...example.sessions[3]!, items: example.sessions[3]!.items.map((i) => (i.kind === 'exercise' && i.variantId === 'curl-biceps-halteres' ? { ...i, sets: 2 } : i)) };
    const NEW: VariantContext = { state: undefined, cfg: DEFAULT_VARIANT_CONFIG };
    let s = startFromPlan(ps, () => NEW, () => true, at(18), 'faite');
    expect(s.location).toBe('maison');
    expect(s.performances.find((p) => p.variantId === 'curl-biceps-halteres')?.plannedSets).toBe(2);
    expect(programSessionDone(ps, [s])).toEqual([]);
    s = finishSession(recordRemainingSets(s, 'crunch-oblique-touche-talons', at(18, 5)), at(18, 10)).session;
    expect(programSessionDone(ps, [s]).map((x) => x.id)).toEqual(['faite']);
    expect(doneCount(example, [s])).toBe(1);

    // Sauvegarde : champ facultatif `program`, relu à l'identique ; absent sans programme ; exercice inconnu refusé.
    const backup = buildBackup({ sessions: [], exercises: LIB, program: example }, at(21));
    expect(backup.schemaVersion).toBe(7);
    const parsed = parseJsonImport(JSON.stringify(backup), LIB, '2026-12-22');
    expect(parsed.kind === 'backup' && parsed.backup.program).toEqual(example);
    expect(buildBackup({ sessions: [], exercises: LIB }, at(21))).not.toHaveProperty('program');
    const unknown = { ...example, sessions: [{ ...example.sessions[0]!, items: [{ kind: 'exercise' as const, variantId: 'inconnu' }] }] };
    const refused = parseJsonImport(JSON.stringify({ ...backup, program: unknown }), LIB, '2026-12-22');
    expect(refused.kind === 'error' && refused.details).toContain('Programme de la semaine : exercice inconnu inconnu.');

    // Remplacé : l'ancien devient le précédent ; un précédent plus ancien est oublié.
    const next = { ...example, id: 'suivant' };
    expect(replaceProgram(example, next, at(20))).toEqual({ program: next, previous: { ...example, replacedAt: at(20) } });
    expect(replaceProgram(null, next, at(20))).toEqual({ program: next, previous: null });
  });
});
