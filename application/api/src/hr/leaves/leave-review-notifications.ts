import type { EntityManager } from 'typeorm';

export async function notifyLeaveReviewers(
  manager: EntityManager,
  leaveRequestId: string,
): Promise<void> {
  await manager.query(
    `INSERT INTO notifications(id,user_id,branch_id,title,message,type,read,created_at,href)
     SELECT gen_random_uuid()::text,u.id,r.branch_id,'Leave request submitted',
            'A leave request is ready for review.','INFO',false,now(),'/leave?requestId='||r.id
     FROM leave_requests r
     JOIN employees e ON e.id=r.employee_id
     CROSS JOIN users u
     WHERE r.id=$1
       AND u.status='ACTIVE'
       AND u.employee_id IS DISTINCT FROM e.id
       AND (CASE WHEN r.assigned_approver_id IS NOT NULL
                  THEN u.id=r.assigned_approver_id
                  ELSE u.role='SUPER_ADMIN'
                    OR (u.role='HR_ADMIN' AND (u.branch_id IS NULL OR u.branch_id=r.branch_id))
                    OR (u.role='BRANCH_MANAGER' AND u.branch_id=r.branch_id)
             END)`,
    [leaveRequestId],
  );
}
