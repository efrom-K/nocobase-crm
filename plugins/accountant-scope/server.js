'use strict';

const { Plugin } = require('@nocobase/server');
const { scopedFilter } = require('./filters');

module.exports = class AccountantScope extends Plugin {
  async load() {
    const db = this.app.db;
    const contractIds = async (collection, objects) => {
      const rows = await db.getRepository(collection).find({ filter: { object_id: { $in: objects } }, fields: ['id'] });
      return rows.map(row => row.id);
    };

    this.app.resourceManager.use(async (ctx, next) => {
      const roles = ctx.state.currentRoles;
      if (!roles?.includes('object_accountant') || roles.some(role => ['root', 'admin', 'chief_accountant'].includes(role))) return next();

      const [rows] = await db.sequelize.query(
        'SELECT object_id FROM crm_accountant_objects WHERE user_id = $1',
        { bind: [ctx.state.currentUser.id] },
      );
      if (!rows.length) return next();
      const objects = rows.map(row => row.object_id).filter(id => id !== null);

      const resource = ctx.action.resourceName;
      const [source, association] = resource.split('.');
      if (association) {
        const repository = db.getRepository(source);
        const collection = typeof repository?.collection?.getField === 'function' && repository.collection.getField(association)?.target;
        const parent = await scopedFilter(source, objects, contractIds);
        if (parent) {
          const id = ctx.action.sourceId;
          if (!id || !await repository.findOne({ filterByTk: id, filter: parent, fields: ['id'] })) {
            ctx.throw(404, 'Запись не найдена');
          }
        }
        const filter = collection && await scopedFilter(collection, objects, contractIds);
        if (filter) ctx.action.mergeParams({ filter });
      } else {
        const filter = await scopedFilter(resource, objects, contractIds);
        if (filter) ctx.action.mergeParams({ filter });
      }
      await next();
    }, { tag: 'crmAccountantScope', after: 'setCurrentRole', before: 'acl' });
  }
};
