function crmObjectRequestVisible(request, objects, actor) {
  if (actor.isAdmin || actor.isCtl) return true;
  const id = Number(actor.id);
  if (!Number.isSafeInteger(id) || id <= 0) return false;
  return objects.some(object => object.name === request.object_name &&
    [object.manager_user_id, object.senior_user_id].some(value => Number(value) === id))
    || [request.responsible_id, request.author_id, request.accept_user_id, request.dept_user_id]
      .some(value => Number(value) === id)
    || Boolean(request.dept && (actor.depts || []).includes(request.dept));
}
