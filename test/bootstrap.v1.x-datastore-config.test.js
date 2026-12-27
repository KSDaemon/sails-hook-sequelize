describe('Sails.js v1.x Sequelize hook tests with different datastore configs (psql)', () => {

    const rc = require('rc'),
        Sequelize = require('sequelize'),
        should = require('should'),
        url = 'postgres://postgres@localhost:5432/sequelize',
        // This database always exists, no model uses it
        otherUrl = 'postgres://postgres@localhost:5432/postgres';

    let db, sails;

    // Lift one of the fixture apps with the given datastores
    const lift = (app, datastores, models) => new Promise((resolve, reject) => {
        const { Sails } = require('sails');
        const config = rc('sails');

        config.appPath = require('path').join(__dirname, 'fixtures', app);
        config.hooks = { ...config.hooks, sequelize: require('../index') };
        config.datastores = datastores;
        config.models = { migrate: 'drop', ...models };

        sails = new Sails();
        sails.lift(config, err => err ? reject(err) : resolve());
    });

    const hasSchema = () => db.showAllSchemas().then(schemas => schemas.includes('sails'));

    before(() => {
        db = new Sequelize(url, { logging: false });
    });

    beforeEach(() => db.query('DROP SCHEMA IF EXISTS sails CASCADE;'));

    afterEach(done => { sails.lower(() => done()); });

    after(() => db.close());

    it('should use dialect set only in connection', async () => {
        await lift('v1.x-no-conn-app', {
            default: { user: 'postgres', database: 'sequelize', dialect: 'postgres', options: { logging: false } }
        });

        should(global.SequelizeConnections.default.getDialect()).equal('postgres');
        should(await hasSchema()).be.true();
    });

    it('should create schemas with dialect set only in connection.options', async () => {
        await lift('v1.x-no-conn-app', {
            default: { url, options: { dialect: 'postgres', logging: false } }
        }, { migrate: 'alter' });

        should(await hasSchema()).be.true();
    });

    it('should skip datastores without dialect and options', async () => {
        await lift('v1.x-no-conn-app', {
            default: { url, dialect: 'postgres', options: { dialect: 'postgres', logging: false } },
            empty: {},
            redis: { url: 'redis://localhost:6379' }
        });

        should(Object.keys(global.SequelizeConnections)).eql(['default']);
    });

    it('should create schemas only in the database that uses them', async () => {
        const queries = [];

        await lift('v1.x-no-conn-app', {
            default: { url, dialect: 'postgres', options: { dialect: 'postgres', logging: false } },
            other: { url: otherUrl, dialect: 'postgres', options: { dialect: 'postgres', logging: sql => queries.push(sql) } }
        });

        should(await hasSchema()).be.true();
        should(queries.filter(sql => sql.includes('CREATE SCHEMA'))).be.empty();
    });

    it('should create schemas alongside with Waterline models', async () => {
        // Good is a Waterline model in this app, the others are Sequelize models
        await lift('v1.x-sequelize-waterline-app', {
            sqlite: { url, dialect: 'postgres', options: { dialect: 'postgres', logging: false } }
        });

        should(global.SequelizeConnections.sqlite.getDialect()).equal('postgres');
    });
});
