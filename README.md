# Auzbright

The Auzbright website. The staff CRM and CMS (Laravel) lives in its own repository: [devriazul/auzbright-crm](https://github.com/devriazul/auzbright-crm).

| Folder | What it is |
| --- | --- |
| [`frontend/`](frontend/) | The website: Next.js 16, exported as static HTML. See [`frontend/README.md`](frontend/README.md) for everything about it. |

## Run the website

```sh
cd frontend
npm install
npm run dev        # http://localhost:3000
```

Deploy the GitHub Pages preview from the same folder with `npm run deploy:preview`.

## Run the CRM preview

The CRM is in [auzbright-crm](https://github.com/devriazul/auzbright-crm). Clone it into `backend/` (ignored by this repository), then:

```sh
git clone https://github.com/devriazul/auzbright-crm.git backend
cd backend
composer setup
php artisan db:seed
php artisan serve  # CRM: http://localhost:8000/crm · signing page: http://localhost:8000/sign/SGN-3021
```
