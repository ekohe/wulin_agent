Rails.application.routes.draw do
  resources :demo_customers
  resources :demo_commentary_positions
  resources :demo_bookings
  resources :people do
    post :greet, on: :collection
    post :tag, on: :collection
  end
  root to: "homepage#index"

  mount WulinAgent::Engine => "/wulin_agent"
end
