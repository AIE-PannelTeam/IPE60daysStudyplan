// Paper pattern and zones, used by stats.js to estimate marks from ticked questions.
// Source: the "Exam Pattern & Weightage" page of each student guide. CEC Second Year guides have no
// chapter table, so it uses the pattern on page 1 of its 60-day plan and spreads marks by question count.
//
// A section is [question types, marks each, how many to answer, how many are printed, questions per chapter].
// 0.5 means the guide says the question may or may not come from that chapter.
const V = w => ['V', 2, 10, 10, w], S = w => ['SM', 4, 6, 8, w], L = w => ['L', 8, 2, 3, w];   // 60-mark papers
const S7 = w => ['S', 4, 5, 7, w], L7 = w => ['L', 7, 5, 7, w];                                  // 75-mark Maths papers

const PHYSICS1 = [V([2,1,0,0,0,1,0,0,1,1,2,1,0,1]), S([0,1,1,1,0,1,0,1,1,1,0,0,1,0]), L([0,0,0,0,1,0,1,0,0,0,0,1,0,0])];
const CHEMISTRY1 = [V([0,1,1,1,1,1,2,0,2,1]), S([1,0,2,1,1,2,0,1,0,0]), L([1,1,0,0,0,0,0,0,0,1])];
const PHYSICS2 = [V([0,1,0,0,0,0,1,2,0,1,1,2,0,0,1,1]), S([0,1,1,1,1,0,1,0,1,0,0,0,1,0,1,0]), L([1,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0])];
const CHEMISTRY2 = [V([1,1,1,0,1,.5,1,2,0,1,.5,0,1]), S([.5,1,0,1,1,1,1,0,1,.5,.5,0,.5]), L([0,0,1,0,0,1,0,0,0,0,0,1,0])];

// Zones: marks where Passing, Safe and Scoring begin, in one paper.
const SCIENCE = [35, 45, 55], ARTS = [45, 55, 70];
const paper = (name, max, parts) => ({ name, max, parts });

export const MARKS = {
  mpc1: { zones: SCIENCE, papers: [
    paper('Maths 1A', 60, { A: [V([1,1,1,0,2,1,0,2,0,0,1,1]), S([0,1,0,1,1,1,1,0,1,1,0,1]), L([0,0,0,0,1,0,1,1,0,0,0,0])] }),
    paper('Maths 1B', 60, { B: [V([0,0,2,0,1,0,1,2,2,2]), S([1,1,0,2,0,0,0,1,1,2]), L([0,0,1,0,0,1,0,0,1,0])] }),
    paper('Physics', 60, { P: PHYSICS1 }), paper('Chemistry', 60, { C: CHEMISTRY1 })] },
  mpc2: { zones: SCIENCE, papers: [
    paper('Maths 2A', 75, { A: [V([2,1,1,1,2,1,0,1,0,1]), S7([1,0,1,0,2,0,1,0,2,0]), L7([0,1,0,1,0,2,0,1,1,1])] }),
    paper('Maths 2B', 75, { B: [V([2,1,1,0,1,2,2,1]), S7([1,1,0,2,1,0,1,1]), L7([2,0,1,0,0,2,1,1])] }),
    paper('Physics', 60, { P: PHYSICS2 }), paper('Chemistry', 60, { C: CHEMISTRY2 })] },
  bipc1: { zones: SCIENCE, papers: [
    paper('Botany', 60, { B: [V([2,1,0,1,0,1,0,0,0,1,1,1,1,1]), S([1,0,1,1,1,1,1,1,1,0,0,0,0,0]), L([1,1,1,0,0,0,0,0,0,0,0,0,0,0])] }),
    paper('Zoology', 60, { Z: [V([2,1,1,3,0,1,1,1]), S([1,1,1,1,1,1,1,1]), L([0,1,1,0,1,0,0,0])] }),
    paper('Physics', 60, { P: PHYSICS1 }), paper('Chemistry', 60, { C: CHEMISTRY1 })] },
  bipc2: { zones: SCIENCE, papers: [
    paper('Botany', 60, { B: [V([1,1,1,1,.5,.5,.5,1,1,1,.5,.5,.5,.5]), S([1,1,.5,.5,.5,.5,.5,.5,0,1,.5,1,.5,.5]), L([0,0,1,0,0,.5,.5,.5,.5,0,0,0,0,0])] }),
    paper('Zoology', 60, { Z: [V([.5,.5,1,.5,.5,1,1,1,.5,1,1,1,1]), S([0,.5,1,0,.5,1,1,1,1,.5,.5,1,.5]), L([1,0,1,.5,.5,0,0,0,0,0,0,0,0])] }),
    paper('Physics', 60, { P: PHYSICS2 }), paper('Chemistry', 60, { C: CHEMISTRY2 })] },
  cec1: { zones: ARTS, papers: [
    paper('Commerce and Accountancy', 80, {
      C: [['V', 2, 6, 9, [1,1,1,1,1,0,1,0,2,1]], ['S', 4, 4, 6, [1,1,1,1,0,1,1,0,0,0]], ['L', 6, 2, 3, [0,0,0,0,1,0,0,1,0,1]]],
      A: [['V', 2, 5, 9, [1,2,0,1,2,0,1,1,1,0]], ['P', 6, 3, 5, [0,1,1,1,0,1,1,0,0,0]], ['D', 12, 1, 1, [0,0,0,0,0,0,0,0,0,1]]] }),
    paper('Economics', 80, { N: [['V', 2, 12, 16, [2,2,2,1,1,2,0,2,2,2]], ['S', 4, 8, 12, [1,1,2,1,1,1,1,1,1,2]], ['L', 8, 3, 5, [0,1,0,1,1,0,1,1,0,0]]] }),
    // The Civics weightage table splits some chapters differently from the plan; its counts are moved to the plan's chapters.
    paper('Civics', 80, { P: [['V', 2, 12, 16, [3,3,0,1,2,0,1,1,1,1,1.5,1.5]], ['S', 4, 8, 12, [1,2,1,2,1,1,1,.5,.5,1,.5,.5]], ['L', 8, 3, 5, [1,0,0,1,0,0,0,1,0,0,2,0]]] })] },
  cec2: { zones: ARTS, papers: [
    paper('Commerce and Accountancy', 100, {
      M: [['V', 2, 5, 8], ['S', 5, 4, 6], ['L', 10, 2, 3]],
      A: [['V', 2, 5, 5], ['S', 5, 2, 4], ['L', 10, 1, 2], ['X', 20, 1, 1]] }),
    paper('Economics', 100, { E: [['V', 2, 15, 20], ['S', 5, 8, 12], ['L', 10, 3, 5]] }),
    paper('Civics', 100, { C: [['V', 2, 15, 20], ['S', 5, 8, 12], ['L', 10, 3, 5]] })] },
};
