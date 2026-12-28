'use strict';

const { Plugin } = require('@nocobase/server');
const { isProtectedWrite } = require('./guard');
const { createDirectorOperations, isDirectorSession, OperationError } = require('./director-operations');

module.exports = class UserAccess extends Plugin {
  async load() {
    const db = this.app.db;
    const query = (sql, bind) => db.sequelize.query(sql, { bind });
    const readOnly = async id => {
      const [rows] = await query('SELECT 1 FROM crm_readonly_users WHERE user_id = $1', [id]);
      return rows.length > 0;
    };

    this.app.resourceManager.use(async (ctx, next) => {
      const id = ctx.state.currentUser?.id;
      if (!id) return next();
      const { resourceName, actionName } = ctx.action;
      const isAuthCheck = resourceName === 'auth' && actionName === 'check';
      if (isAuthCheck) {
        const mode = await readOnly(id);
        await next();
        if (ctx.body) ctx.body = { ...(ctx.body.toJSON?.() ?? ctx.body), crmReadOnly: mode };
        return;
      }
      if (isProtectedWrite(resourceName, actionName) && await readOnly(id)) ctx.throw(403, 'Доступ только для просмотра');
      await next();
    }, { tag: 'crmUserAccess', after: 'auth', before: 'acl' });

    require('./registry-numbers').install(this.app, readOnly);

    const target = ctx => {
      const id = Number(ctx.action.params.filterByTk);
      if (!Number.isSafeInteger(id) || id < 1) ctx.throw(400, 'Не указана учётка');
      return id;
    };
    this.app.resourceManager.define({
      name: 'crmUserAccess',
      actions: {
        get: async ctx => { ctx.body = { readOnly: await readOnly(target(ctx)) }; },
        update: async ctx => {
          const id = target(ctx);
          const mode = ctx.action.params.values?.readOnly;
          if (typeof mode !== 'boolean') ctx.throw(400, 'Укажите режим доступа');
          if (id === 1) ctx.throw(403, 'Режим этой учётки нельзя изменить');
          const user = await db.getRepository('users').findOne({ filterByTk: id, appends: ['roles'] });
          if (!user) ctx.throw(404, 'Учётка не найдена');
          if (user.roles?.some(role => role.name === 'root')) ctx.throw(403, 'Режим этой учётки нельзя изменить');
          if (mode) await query('INSERT INTO crm_readonly_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
          else await query('DELETE FROM crm_readonly_users WHERE user_id = $1', [id]);
          ctx.body = { readOnly: mode };
        },
      },
    });
    this.app.acl.allow('crmUserAccess', ['get', 'update'], ctx =>
      ctx.state.currentRoles?.some(role => role === 'admin' || role === 'root'));

    const director = createDirectorOperations(db);
    const runDirector = action => async ctx => {
      try { ctx.body = await director[action](ctx.state, ctx.action.params.values); }
      catch (err) {
        if (err instanceof OperationError) ctx.throw(err.status, err.message);
        ctx.throw(500, 'Не удалось сохранить изменение');
      } finally {
        ctx.action.params={}; if(ctx.request){ctx.request.body=undefined;delete ctx.request.rawBody;}
      }
    };
    this.app.resourceManager.define({name:'crmDirectorAho', actions:{
      options:runDirector('options'), expenseStep:runDirector('expenseStep'), skudMark:runDirector('skudMark'),
    }});
    this.app.acl.allow('crmDirectorAho', ['options','expenseStep','skudMark'], ctx => isDirectorSession(ctx.state));
  }
};
