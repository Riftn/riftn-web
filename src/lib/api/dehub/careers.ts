import { apiCall, authedUpload } from './core';

export type Workplace = 'remote' | 'hybrid' | 'onsite';
export type Employment = 'full_time' | 'part_time' | 'contract' | 'internship';
export const WORKPLACES: readonly Workplace[] = ['remote', 'hybrid', 'onsite'];
export const EMPLOYMENTS: readonly Employment[] = ['full_time', 'part_time', 'contract', 'internship'];

export interface Company {
  id: string;
  name: string;
  slug: string;
  /** The confirmed work email's domain. */
  domain: string;
  /** The first person who posted for it. */
  address: string | null;
  username: string | null;
  avatarImageUrl: string | null;
}
export interface CompanyRow extends Company { openRoles: number }

export interface Job {
  id: string;
  title: string;
  /** The end of its link. Missing until the API has job links. */
  slug?: string;
  /** Ends of links it had before a rename; they still open it. */
  oldSlugs?: string[];
  /** CDN key of its picture, or ''. */
  imageUrl?: string;
  location: string;
  workplace: Workplace;
  employment: Employment;
  salary: string;
  description: string;
  riftnInterview: boolean;
  createdAt: string;
  expiresAt: string;
}
export interface MyJob extends Job { live: boolean; applicants: number }
export interface CompanyPage extends CompanyRow { jobs: Job[] }
export interface MyCareers { company: Company | null; jobs: MyJob[]; canSkipVideo: boolean }
export interface Applicant {
  id: string;
  name: string;
  message: string;
  link: string;
  createdAt: string;
  address: string;
  username: string | null;
  avatarImageUrl: string | null;
}
export type JobDraft = Pick<Job, 'title' | 'location' | 'workplace' | 'employment' | 'salary' | 'description' | 'riftnInterview' | 'imageUrl'>;

const call = async <T>(path: string, method: 'GET' | 'POST' | 'PATCH' = 'GET', body?: object, requiresAuth = true): Promise<T> =>
  (await apiCall<{ result: T }>(`/api/careers${path}`, { method, body: body as Record<string, unknown> | undefined, requiresAuth })).result;

export const getCompanies = () => call<CompanyRow[]>('/companies', 'GET', undefined, false);
export const getCompany = (slug: string) => call<CompanyPage>(`/companies/${encodeURIComponent(slug)}`, 'GET', undefined, false);
export const getMyCareers = () => call<MyCareers>('/mine');
export const getAppliedJobs = () => call<string[]>('/applied');
export const sendWorkEmailCode = (email: string) => call<{ domain: string; link: string }>('/email', 'POST', { email });
export const confirmCompany = (input: { email: string; code: string; name: string }) => call<MyCareers>('/company', 'POST', input);
export const postJob = (job: JobDraft) => call<Job>('/jobs', 'POST', job);
export const editJob = (id: string, job: JobDraft) => call<Job>(`/jobs/${id}`, 'PATCH', job);
/** Uploads a picture for a job; answers with the key to save on it. */
export async function uploadJobPicture(file: File): Promise<string> {
  const form = new FormData();
  form.append('picture', file);
  return (await authedUpload<{ result: string }>('/api/careers/picture', form)).result;
}
export const setJobOpen = (id: string, open: boolean) => call<Job>(`/jobs/${id}/open`, 'POST', { open });
export const applyToJob = (id: string, input: { name: string; message: string; link: string }) => call<{ applied: true }>(`/jobs/${id}/apply`, 'POST', input);
export const getApplicants = (id: string) => call<Applicant[]>(`/jobs/${id}/applicants`);
