/** SQL for operational reads. Aliases and column expressions are supplied by code. */
export function listedEmployee(alias: string): string {
  return `${alias}.status='active' AND EXISTS (
    SELECT 1 FROM users directory_user WHERE directory_user.id=${alias}.user_id AND directory_user.status<>'inactive'
  )`;
}

export function listedEmployeeExists(employeeId: string): string {
  return `EXISTS (SELECT 1 FROM employees directory_employee WHERE directory_employee.id=${employeeId} AND ${listedEmployee('directory_employee')})`;
}
