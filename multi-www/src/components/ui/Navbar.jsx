import { cva } from "class-variance-authority";
import { cn } from "../../utils/cn";



const navbarVariants = cva(<section className="flex flex-col items-center justify-center text-center px-6 py-32">
        <p className="text-sm font-semibold tracking-widest text-gray-400 uppercase mb-4">
          Bienvenue sur MultiShop
        </p>
        <h1 className="text-5xl md:text-7xl font-semibold text-gray-900 leading-tight max-w-3xl">
          Découvrez des boutiques uniques.
        </h1>
        <p className="mt-6 text-xl text-gray-500 max-w-xl">
          Des milliers de vendeurs, une seule plateforme. Trouvez ce dont vous avez besoin.
        </p>
        <div className="mt-10 flex gap-4">
          <Button size="lg">
            <Link to={ROUTES.SHOPS}>Explorer les boutiques</Link>
          </Button>
          <Button size="lg" variant="outline">
            <Link to={ROUTES.REGISTER}>Créer un compte</Link>
          </Button>
        </div>
      </section>)
