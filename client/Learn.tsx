import { effort, showIt } from '../shared/effort.ts';
import { learn } from '../shared/learning.ts';
import { SkillLogo } from './SkillLogo.tsx';

/** Places to start with a skill, then searches for anything newer. */
export function Learn({ skill }: { skill: string }) {
  const { start, search } = learn(skill);
  return (
    <div className="learn">
      {start.length > 0 && <p><span>Start with</span>{start.map(({ name, url }) => <a key={url} href={url} target="_blank" rel="noopener">{name}</a>)}</p>}
      <p><span>Search</span>{search.map(({ name, url }) => <a key={url} href={url} target="_blank" rel="noopener" aria-label={`Search ${name} for ${skill}`}>{name}</a>)}</p>
    </div>
  );
}

/** Opens under a job's skills when one is pressed. `skills` has several when the advert accepts any one of them. */
export function SkillHelp({ skills, have }: { skills: string[]; have: boolean }) {
  return (
    <div className="skill-help" role="status">
      {skills.length > 1 && <p>Any one of these is enough.</p>}
      {skills.map((skill) => (
        <div key={skill}>
          <h4><SkillLogo skill={skill} size={20} />{skill}</h4>
          {have ? <p>You have this one. These can take you further.</p> : <><p>Time to learn the basics: about {effort(skill).label.toLowerCase().replace(/^often /, '')} at 5 hours a week.</p><p>On your CV: {showIt(skill)}</p></>}
          <Learn skill={skill} />
        </div>))}
    </div>
  );
}
