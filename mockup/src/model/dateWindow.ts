export const DASHBOARD_DAY_COUNT = 14
export const DASHBOARD_DAYS_BACK = DASHBOARD_DAY_COUNT - 1
export const DASHBOARD_DATE_LABEL_STEP_DAYS = 2
export const DASHBOARD_DATE_LABEL_OFFSETS = Array.from(
  {
    length: Math.floor(
      DASHBOARD_DAYS_BACK / DASHBOARD_DATE_LABEL_STEP_DAYS,
    ) - 1,
  },
  (_, index) => (index + 2) * DASHBOARD_DATE_LABEL_STEP_DAYS,
)
