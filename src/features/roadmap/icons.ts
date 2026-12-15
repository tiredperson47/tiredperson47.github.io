import { BadgeCheck, BookOpen, Briefcase, Cpu, Flag, FlaskConical, GraduationCap, Swords, Terminal, Users } from 'lucide-react';

const icons = new Map([
  ['milestone', Flag], ['competition', Swords], ['certification', BadgeCheck], ['organization', Users],
  ['employment', Briefcase], ['project', Cpu], ['research', FlaskConical], ['training', BookOpen],
  ['education', GraduationCap], ['lab', Terminal],
]);

export const milestoneIcon = (type: string) => icons.get(type) ?? Flag;
