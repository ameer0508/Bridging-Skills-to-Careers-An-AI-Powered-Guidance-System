export type WorldwideFilter = 'all' | 'true' | 'false';

export interface JobFilterState {
  searchKeyword: string;
  searchLocation: string;
  salaryMin: string;
  remoteOnly: boolean;
  worldwideFilter: WorldwideFilter;
  countryFilter: string;
  seniorityFilter: string;
  employmentType: string;
  datePosted: string;
  sortBy: 'match' | 'date' | 'salary' | 'relevance';
  page: number;
  pageSize: number;
}

export const DEFAULT_JOB_FILTERS: JobFilterState = {
  searchKeyword: '',
  searchLocation: '',
  salaryMin: '',
  remoteOnly: false,
  worldwideFilter: 'all',
  countryFilter: '',
  seniorityFilter: '',
  employmentType: 'ALL',
  datePosted: 'all',
  sortBy: 'match',
  page: 1,
  pageSize: 20,
};

export function buildOpportunityParams(
  applied: { keyword: string; location: string; salaryMin: string },
  filters: Pick<
    JobFilterState,
    'remoteOnly' | 'worldwideFilter' | 'countryFilter' | 'seniorityFilter' | 'employmentType' | 'datePosted' | 'sortBy' | 'page' | 'pageSize'
  >
) {
  return {
    provider: 'himalayas',
    search: applied.keyword || undefined,
    location: applied.location || undefined,
    country: filters.countryFilter || undefined,
    worldwide: filters.worldwideFilter !== 'all' ? filters.worldwideFilter : undefined,
    seniority: filters.seniorityFilter || undefined,
    remote: filters.remoteOnly ? 'true' : undefined,
    employmentType: filters.employmentType !== 'ALL' ? filters.employmentType : undefined,
    datePosted: filters.datePosted !== 'all' ? filters.datePosted : undefined,
    salaryMin: applied.salaryMin || undefined,
    sortBy: filters.sortBy,
    page: filters.page,
    limit: filters.pageSize,
  };
}
