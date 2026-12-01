/** Public routes bypass AuthGuard, so their SQL must enforce module availability. */
export const publicReservationBranch = (branchAlias: 'b' | 'branches', allowWindDown = false) => `EXISTS (
  SELECT 1 FROM companies booking_company
  JOIN system_modules booking_module ON booking_module.key='operations.reservations' AND booking_module.available
  LEFT JOIN company_modules booking_company_module ON booking_company_module.company_id=booking_company.id AND booking_company_module.module_key=booking_module.key
  LEFT JOIN branch_modules booking_branch_module ON booking_branch_module.branch_id=${branchAlias}.id AND booking_branch_module.module_key=booking_module.key
  WHERE booking_company.id=${branchAlias}.company_id AND booking_company.status='ACTIVE'
    AND GREATEST(
      CASE COALESCE(booking_company_module.state,CASE WHEN booking_company.legacy_module_defaults THEN 'ENABLED' ELSE 'DISABLED' END)
        WHEN 'ENABLED' THEN 0 WHEN 'WIND_DOWN' THEN 1 WHEN 'READ_ONLY' THEN 2 ELSE 3 END,
      CASE COALESCE(booking_branch_module.state,'INHERIT')
        WHEN 'INHERIT' THEN 0 WHEN 'ENABLED' THEN 0 WHEN 'WIND_DOWN' THEN 1 WHEN 'READ_ONLY' THEN 2 ELSE 3 END
    ) ${allowWindDown ? 'IN (0,1)' : '=0'}
)`;
